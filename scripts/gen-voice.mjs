/**
 * 预生成「听做相反」的口令音频（10 条动作口令）。
 *
 * 语音来自本机 Voice Studio 网关（默认 http://127.0.0.1:8810，CosyVoice3 引擎，
 * 接口见 C:\voice-studio\docs\api\INTEGRATION.md：POST /batches → 轮询 → GET /audio/{file}）。
 *
 * 用法：
 *   node scripts/gen-voice.mjs                      # 默认音色 sugar_voice_c3，写入 public/audio/opposite/
 *   node scripts/gen-voice.mjs --voice=eve          # 换音色（网关 /voices 里支持 c3 的：eve / eve_prompt / sugar_voice_c3）
 *   node scripts/gen-voice.mjs --gateway=http://192.168.3.33:8810
 *   node scripts/gen-voice.mjs --raw                # 不做裁静音/归一化，原样保存
 *
 * 产出是 PCM16 单声道 wav，已裁掉首尾静音（保留 60ms/180ms 余量）、峰值归一化并加淡入淡出，
 * 点「听口令」后立即出声。游戏端只按 <actionId>.wav 引用这些文件，文本与
 * games/opposite/actions.tsx 的 ACTION_LABEL 保持一致（改口令字时两边一起改）。
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'public', 'audio', 'opposite');

/** 顺序与 ACTION_LABEL 的键一致；text 末尾的「！」让短词有自然语调 */
const CLIPS = [
  { id: 'stand', label: '起立' },
  { id: 'squat', label: '蹲下' },
  { id: 'handsUp', label: '举起手' },
  { id: 'handsDown', label: '放下手' },
  { id: 'eyesOpen', label: '睁眼' },
  { id: 'eyesClosed', label: '闭眼' },
  { id: 'turnLeft', label: '向左转' },
  { id: 'turnRight', label: '向右转' },
  { id: 'nod', label: '点点头' },
  { id: 'shake', label: '摇摇头' },
];

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
    return m ? [m[1], m[2] ?? 'true'] : [a, 'true'];
  }),
);
const GATEWAY = (args.gateway ?? process.env.VOICE_GATEWAY ?? 'http://127.0.0.1:8810').replace(/\/+$/, '');
const VOICE = args.voice ?? 'sugar_voice_c3';
const RAW = args.raw === 'true';
const POLL_MS = 2000;
const TIMEOUT_MS = 10 * 60 * 1000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fail(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

/* ---------------- wav 后处理（PCM16 单声道/多声道通用） ---------------- */

function parseWav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('不是 RIFF/WAVE 文件');
  }
  let fmt = null;
  let data = null;
  let p = 12;
  while (p + 8 <= buf.length) {
    const id = buf.toString('ascii', p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    const body = p + 8;
    if (id === 'fmt ') {
      fmt = {
        format: buf.readUInt16LE(body),
        channels: buf.readUInt16LE(body + 2),
        sampleRate: buf.readUInt32LE(body + 4),
        bits: buf.readUInt16LE(body + 14),
      };
    } else if (id === 'data') {
      data = { offset: body, size: Math.min(size, buf.length - body) };
    }
    p = body + size + (size % 2);
  }
  if (!fmt || !data) throw new Error('缺少 fmt 或 data 块');
  return { fmt, data };
}

function buildWav(samples, fmt) {
  const channels = fmt.channels;
  const bytes = samples.length * 2;
  const h = Buffer.alloc(44);
  h.write('RIFF', 0, 'ascii');
  h.writeUInt32LE(36 + bytes, 4);
  h.write('WAVE', 8, 'ascii');
  h.write('fmt ', 12, 'ascii');
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(fmt.sampleRate, 24);
  h.writeUInt32LE(fmt.sampleRate * channels * 2, 28);
  h.writeUInt16LE(channels * 2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36, 'ascii');
  h.writeUInt32LE(bytes, 40);
  const body = Buffer.alloc(bytes);
  for (let i = 0; i < samples.length; i++) body.writeInt16LE(samples[i], i * 2);
  return Buffer.concat([h, body]);
}

function trimAndNormalize(buf) {
  const { fmt, data } = parseWav(buf);
  if (fmt.format !== 1 || fmt.bits !== 16) {
    return { buf, note: `非 PCM16（format=${fmt.format}, bits=${fmt.bits}），原样保存` };
  }
  const ch = fmt.channels;
  const n = Math.floor(data.size / 2);
  const src = new Int16Array(n);
  for (let i = 0; i < n; i++) src[i] = buf.readInt16LE(data.offset + i * 2);
  const frames = Math.floor(n / ch);
  const rawSec = frames / fmt.sampleRate;

  let peak = 0;
  for (let i = 0; i < n; i++) {
    const v = Math.abs(src[i]);
    if (v > peak) peak = v;
  }
  if (peak === 0) return { buf, note: '全静音', rawSec, sec: rawSec };

  // -36dB 以下视为静音；帧级判定，避免个别通道误判
  const thr = peak * Math.pow(10, -36 / 20);
  let first = 0;
  let last = frames - 1;
  const loud = (f) => {
    for (let c = 0; c < ch; c++) if (Math.abs(src[f * ch + c]) > thr) return true;
    return false;
  };
  while (first < frames && !loud(first)) first++;
  while (last > first && !loud(last)) last--;
  if (first >= frames) return { buf, note: '未检出语音', rawSec, sec: rawSec };

  const lead = Math.round(0.06 * fmt.sampleRate);
  const tail = Math.round(0.18 * fmt.sampleRate);
  const s0 = Math.max(0, first - lead);
  const s1 = Math.min(frames - 1, last + tail);
  const outFrames = s1 - s0 + 1;
  const out = new Int16Array(outFrames * ch);

  const targetPeak = 0.84 * 32767; // ≈ -1.5 dBFS，儿童内容留一点余量不刺耳
  const gain = targetPeak / peak;
  const fadeIn = Math.min(Math.round(0.008 * fmt.sampleRate), outFrames);
  const fadeOut = Math.min(Math.round(0.03 * fmt.sampleRate), outFrames);
  for (let f = 0; f < outFrames; f++) {
    let g = gain;
    if (f < fadeIn) g *= f / fadeIn;
    if (f >= outFrames - fadeOut) g *= (outFrames - 1 - f) / fadeOut;
    for (let c = 0; c < ch; c++) {
      const v = Math.round(src[(s0 + f) * ch + c] * g);
      out[f * ch + c] = Math.max(-32768, Math.min(32767, v));
    }
  }
  return { buf: buildWav(out, fmt), rawSec, sec: outFrames / fmt.sampleRate, rate: fmt.sampleRate, peakDb: 20 * Math.log10(peak / 32768) };
}

/* ---------------- 调网关 ---------------- */

async function main() {
  let health;
  try {
    const r = await fetch(`${GATEWAY}/health`, { signal: AbortSignal.timeout(5000) });
    health = await r.json();
  } catch (e) {
    fail(`连不上语音网关 ${GATEWAY}（${e.message}）。先确认 Voice Studio 在运行：curl ${GATEWAY}/health`);
  }
  if (!health.ok || !health.engines?.c3?.ok) {
    fail(`语音网关不健康：${JSON.stringify(health).slice(0, 200)}`);
  }
  const voices = (await (await fetch(`${GATEWAY}/voices`)).json()).voices ?? [];
  if (!voices.some((v) => v.name === VOICE)) {
    fail(`网关没有音色「${VOICE}」，可用：${voices.map((v) => v.name).join(' / ')}`);
  }

  console.log(`网关 ${GATEWAY} · 音色 ${VOICE} · ${CLIPS.length} 条口令`);
  const sub = await fetch(`${GATEWAY}/batches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      voice: VOICE,
      engine: 'c3',
      metadata: { project: 'tangram-arcade', set: 'opposite' },
      items: CLIPS.map((c) => ({ text: `${c.label}！`, metadata: { id: c.id } })),
    }),
  });
  if (!sub.ok) fail(`提交批次失败 HTTP ${sub.status}：${(await sub.text()).slice(0, 300)}`);
  let batch = await sub.json();
  const batchId = batch.id;
  console.log(`批次 ${batchId} 已提交，等待合成…`);

  const t0 = Date.now();
  let lastLine = '';
  while (!['done', 'partial', 'cancelled'].includes(batch.status)) {
    if (Date.now() - t0 > TIMEOUT_MS) fail(`批次 ${batchId} 超时（10 分钟），状态 ${batch.status}`);
    await sleep(POLL_MS);
    const r = await fetch(`${GATEWAY}/batches/${batchId}`);
    if (!r.ok) fail(`查询批次失败 HTTP ${r.status}`);
    batch = await r.json();
    const line = `${batch.status} ${batch.counts?.done ?? 0}/${batch.counts?.total ?? '?'}（${Math.round(batch.percent ?? 0)}%）`;
    if (line !== lastLine) {
      console.log(`  ${line}`);
      lastLine = line;
    }
  }
  console.log(`批次结束：${batch.status}，用时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  await mkdir(OUT_DIR, { recursive: true });
  const results = [];
  for (let i = 0; i < CLIPS.length; i++) {
    const clip = CLIPS[i];
    const item = (batch.items ?? []).find((it) => it.index === i) ?? batch.items?.[i];
    if (!item || item.status !== 'done' || !item.audio_url) {
      results.push({ clip, ok: false, err: item?.error ?? item?.status ?? '无结果' });
      continue;
    }
    const audioRes = await fetch(`${GATEWAY}${item.audio_url}`);
    if (!audioRes.ok) {
      results.push({ clip, ok: false, err: `下载失败 HTTP ${audioRes.status}` });
      continue;
    }
    const rawBuf = Buffer.from(await audioRes.arrayBuffer());
    let out = { buf: rawBuf, rawSec: null, sec: null };
    let note = '原样保存（--raw）';
    if (!RAW) {
      try {
        out = trimAndNormalize(rawBuf);
        note = out.note ?? '';
      } catch (e) {
        note = `后处理失败（${e.message}），原样保存`;
      }
    }
    const dest = join(OUT_DIR, `${clip.id}.wav`);
    await writeFile(dest, out.buf);
    results.push({ clip, ok: true, file: relative(ROOT, dest), bytes: out.buf.length, rawSec: out.rawSec, sec: out.sec, note });
  }

  let bad = 0;
  console.log('\n产出：');
  for (const r of results) {
    if (!r.ok) {
      bad++;
      console.log(`  ✗ ${r.clip.id}（${r.clip.label}）：${r.err}`);
      continue;
    }
    const dur = r.sec != null ? `${r.rawSec.toFixed(2)}s → ${r.sec.toFixed(2)}s` : `${(r.bytes / 48000).toFixed(2)}s?`;
    console.log(`  ✓ ${r.clip.id.padEnd(10)} ${r.clip.label.padEnd(4)} ${(r.bytes / 1024).toFixed(0).padStart(4)}KB  ${dur}  ${r.file}${r.note ? `（${r.note}）` : ''}`);
  }
  if (bad) {
    console.error(`\n有 ${bad} 条未生成，游戏会自动回退到 speechSynthesis / 屏幕大字。`);
    process.exitCode = 1;
  } else {
    console.log(`\n全部 ${results.length} 条已写入 ${relative(ROOT, OUT_DIR)}/，重新 npm run build 后生效。`);
  }
}

main().catch((e) => fail(e.stack ?? String(e)));
