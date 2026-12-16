/**
 * 预生成本项目所有需要「读出来」的语音（本机 Voice Studio 网关，默认 http://127.0.0.1:8810，
 * CosyVoice3 引擎，接口见 C:\voice-studio\docs\api\INTEGRATION.md：POST /batches → 轮询 → GET /audio/{file}）。
 *
 * 四套语音（都可单独生成；默认 --set=all）：
 *   opposite  听做相反：10 条动作口令 → public/audio/opposite/<动作 id>.wav（文本取自 games/opposite/actions.tsx 的 ACTION_LABEL）
 *   emotion   心情小管家：24 句情境故事 → public/audio/emotion/<关卡 id>-r<第几题>.wav（文本从 games/emotion/content.ts 解析）
 *   story     故事接龙：9 段故事句子 → public/audio/story/<关卡 id>.wav（文本从 games/story/stories.ts 解析）
 *   huddle    图形抱团：4 条抱团口令（2/3/4/5 个抱一团）→ public/audio/huddle/size-<人数>.wav（人数从 games/huddle/content.ts 解析）
 *
 * 用法：
 *   node scripts/gen-voice.mjs                        # 默认音色 sugar_voice_c3，生成四套全部
 *   node scripts/gen-voice.mjs --set=emotion,story    # 只生成指定套（opposite / emotion / story / huddle / all）
 *   node scripts/gen-voice.mjs --set=opposite --voice=eve   # 换音色（网关 /voices 里支持 c3 的：eve / eve_prompt / sugar_voice_c3）
 *   node scripts/gen-voice.mjs --gateway=http://192.168.3.33:8810
 *   node scripts/gen-voice.mjs --raw                  # 不做裁静音/归一化，原样保存
 *   node scripts/gen-voice.mjs --dry-run              # 只解析并列出要生成的条目，不调网关
 *
 * 产出是 PCM16 单声道 wav，已裁掉首尾静音（保留 60ms/180ms 余量）、峰值归一化并加淡入淡出，
 * 点「听一听」后立即出声。游戏端按文件名引用这些文件，缺失或播不出来时自动退回浏览器 speechSynthesis。
 * 注意：改了 emotion/content.ts 的 story 或 story/stories.ts 的 caption 后要重新跑本脚本，
 * 解析出的条数不对会直接报错，避免文本改了口令没跟上。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_ROOT = join(ROOT, 'public', 'audio');

/** 顺序与 ACTION_LABEL 的键一致；text 末尾的「！」让短词有自然语调 */
const OPPOSITE_CLIPS = [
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

const EXPECT_COUNTS = { opposite: 10, emotion: 24, story: 9, huddle: 4 };

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
    return m ? [m[1], m[2] ?? 'true'] : [a, 'true'];
  }),
);
const GATEWAY = (args.gateway ?? process.env.VOICE_GATEWAY ?? 'http://127.0.0.1:8810').replace(/\/+$/, '');
const VOICE = args.voice ?? 'sugar_voice_c3';
const RAW = args.raw === 'true';
const DRY_RUN = args['dry-run'] === 'true';
const POLL_MS = 2000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fail(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

/** 文本结尾保证有标点，合成时语调更自然（内容本身已有标点的不动） */
const sentence = (text) => (/[。！？!?]$/.test(text) ? text : `${text}。`);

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

/* ---------------- 各套语音的文本来源 ---------------- */

function oppositeClips() {
  return OPPOSITE_CLIPS.map((c) => ({ id: c.id, label: c.label, text: `${c.label}！` }));
}

/** 从 games/emotion/content.ts 里按出现顺序解析每关每题的 story（不引 TS 运行时，按缩进匹配） */
async function emotionClips() {
  const src = await readFile(join(ROOT, 'games', 'emotion', 'content.ts'), 'utf8');
  const clips = [];
  let levelId = null;
  let n = 0;
  for (const line of src.split(/\r?\n/)) {
    const lm = /^    id: '(emo-\d+)'/.exec(line);
    if (lm) {
      levelId = lm[1];
      n = 0;
      continue;
    }
    const sm = /^        story: '([^']+)'/.exec(line);
    if (!sm) continue;
    if (!levelId) throw new Error('emotion/content.ts 解析失败：story 出现在关卡 id 之前');
    n += 1;
    clips.push({ id: `${levelId}-r${n}`, label: `${levelId} 第 ${n} 题`, text: sentence(sm[1]) });
  }
  return clips;
}

/** 从 games/story/stories.ts 里解析每关 caption */
async function storyClips() {
  const src = await readFile(join(ROOT, 'games', 'story', 'stories.ts'), 'utf8');
  const clips = [];
  let id = null;
  for (const line of src.split(/\r?\n/)) {
    const im = /^    id: '(story-\d+)'/.exec(line);
    if (im) {
      id = im[1];
      continue;
    }
    const cm = /^    caption: '([^']+)'/.exec(line);
    if (!cm) continue;
    if (!id) throw new Error('story/stories.ts 解析失败：caption 出现在关卡 id 之前');
    clips.push({ id, label: id, text: sentence(cm[1]) });
    id = null;
  }
  return clips;
}

/** 从 games/huddle/content.ts 里收集所有出现过的「一团人数」（2/3/4/5），每条一句口令 */
async function huddleClips() {
  const src = await readFile(join(ROOT, 'games', 'huddle', 'content.ts'), 'utf8');
  const sizes = [...new Set([...src.matchAll(/\bsize: (\d+)/g)].map((m) => Number(m[1])))].sort((a, b) => a - b);
  return sizes.map((n) => ({ id: `size-${n}`, label: `${n} 个抱一团`, text: `${n} 个抱一团！` }));
}

async function loadSets(requested) {
  const all = {
    opposite: () => oppositeClips(),
    emotion: emotionClips,
    story: storyClips,
    huddle: huddleClips,
  };
  const names = requested === 'all' ? Object.keys(all) : requested.split(',').map((s) => s.trim()).filter(Boolean);
  if (names.length === 0) fail('--set 不能为空');
  const out = [];
  for (const name of names) {
    if (!all[name]) fail(`不认识的 --set=「${name}」，可选：all / ${Object.keys(all).join(' / ')}`);
    const clips = await all[name]();
    const expect = EXPECT_COUNTS[name];
    if (clips.length !== expect) {
      fail(`${name} 解析出 ${clips.length} 条，预期 ${expect} 条（内容改了但脚本解析没跟上？检查缩进或文本里的单引号）`);
    }
    out.push({ name, clips });
  }
  return out;
}

/* ---------------- 调网关 ---------------- */

async function runSet(set, clips, progress) {
  const outDir = join(OUT_ROOT, set);
  const timeoutMs = Math.max(15, clips.length * 3) * 60 * 1000;
  console.log(`\n— ${set}：${clips.length} 条（音色 ${VOICE}）—`);

  const sub = await fetch(`${GATEWAY}/batches`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      voice: VOICE,
      engine: 'c3',
      metadata: { project: 'tangram-arcade', set },
      items: clips.map((c) => ({ text: c.text, metadata: { id: c.id } })),
    }),
  });
  if (!sub.ok) fail(`提交 ${set} 批次失败 HTTP ${sub.status}：${(await sub.text()).slice(0, 300)}`);
  let batch = await sub.json();
  const batchId = batch.id;

  const t0 = Date.now();
  let lastLine = '';
  while (!['done', 'partial', 'cancelled'].includes(batch.status)) {
    if (Date.now() - t0 > timeoutMs) fail(`批次 ${batchId}（${set}）超时，状态 ${batch.status}`);
    await sleep(POLL_MS);
    const r = await fetch(`${GATEWAY}/batches/${batchId}`);
    if (!r.ok) fail(`查询批次 ${batchId} 失败 HTTP ${r.status}`);
    batch = await r.json();
    const line = `${set} ${batch.status} ${batch.counts?.done ?? 0}/${batch.counts?.total ?? '?'}（${Math.round(batch.percent ?? 0)}%）`;
    if (line !== lastLine) {
      console.log(`  ${line}`);
      lastLine = line;
      progress?.();
    }
  }
  console.log(`  ${set} 批次结束：${batch.status}，用时 ${((Date.now() - t0) / 1000).toFixed(0)}s`);

  await mkdir(outDir, { recursive: true });
  let bad = 0;
  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    const item = (batch.items ?? []).find((it) => it.index === i) ?? batch.items?.[i];
    if (!item || item.status !== 'done' || !item.audio_url) {
      bad += 1;
      console.log(`  ✗ ${clip.id}（${clip.label}）：${item?.error ?? item?.status ?? '无结果'}`);
      continue;
    }
    const audioRes = await fetch(`${GATEWAY}${item.audio_url}`);
    if (!audioRes.ok) {
      bad += 1;
      console.log(`  ✗ ${clip.id}（${clip.label}）：下载失败 HTTP ${audioRes.status}`);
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
    const dest = join(outDir, `${clip.id}.wav`);
    await writeFile(dest, out.buf);
    const dur = out.sec != null ? `${out.rawSec.toFixed(2)}s → ${out.sec.toFixed(2)}s` : `${(out.buf.length / 48000).toFixed(2)}s?`;
    console.log(`  ✓ ${clip.id.padEnd(10)} ${(out.buf.length / 1024).toFixed(0).padStart(4)}KB  ${dur}  ${relative(ROOT, dest)}${note ? `（${note}）` : ''}`);
  }
  if (bad) console.log(`  ${set}：有 ${bad} 条未生成，游戏会自动退回浏览器朗读 / 屏幕文字。`);
  return bad;
}

async function main() {
  const sets = await loadSets(args.set ?? 'all');

  if (DRY_RUN) {
    for (const { name, clips } of sets) {
      console.log(`\n[${name}] ${clips.length} 条 → public/audio/${name}/`);
      for (const c of clips) console.log(`  ${c.id.padEnd(10)} ${c.text}`);
    }
    return;
  }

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

  console.log(`网关 ${GATEWAY} · 音色 ${VOICE} · 套：${sets.map((s) => `${s.name}(${s.clips.length})`).join(' + ')}`);
  let totalBad = 0;
  for (const { name, clips } of sets) {
    totalBad += await runSet(name, clips);
  }
  if (totalBad) {
    console.error(`\n共有 ${totalBad} 条未生成，游戏会自动退回 speechSynthesis / 屏幕文字。`);
    process.exitCode = 1;
  } else {
    console.log(`\n全部 ${sets.reduce((n, s) => n + s.clips.length, 0)} 条已写入 public/audio/，重新 npm run build 后生效。`);
  }
}

main().catch((e) => fail(e.stack ?? String(e)));
