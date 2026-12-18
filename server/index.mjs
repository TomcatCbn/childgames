import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import qrcode from 'qrcode-terminal';
import QRCode from 'qrcode';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/* ---------- 可选文件日志：设了 ARCADE_LOG 就同时写一份（登录自启的守护脚本会设） ---------- */

const LOG_FILE = process.env.ARCADE_LOG || '';
if (LOG_FILE) {
  const stamp = () => new Date().toLocaleString('zh-CN', { hour12: false });
  const text = (v) =>
    typeof v === 'string' ? v : v instanceof Error ? (v.stack ?? v.message) : JSON.stringify(v);
  const toFile = (tag, args) => {
    try {
      appendFileSync(LOG_FILE, `${stamp()} [${tag}] ${args.map(text).join(' ')}\n`, 'utf8');
    } catch {}
  };
  try {
    if (statSync(LOG_FILE).size > 1024 * 1024) writeFileSync(LOG_FILE, '');
  } catch {}
  const rawLog = console.log.bind(console);
  const rawWarn = console.warn.bind(console);
  const rawErr = console.error.bind(console);
  console.log = (...a) => {
    toFile('info', a);
    rawLog(...a);
  };
  console.warn = (...a) => {
    toFile('warn', a);
    rawWarn(...a);
  };
  console.error = (...a) => {
    toFile('error', a);
    rawErr(...a);
  };
  process.on('uncaughtException', (err) => {
    toFile('fatal', [err]);
    process.exit(1);
  });
  process.on('unhandledRejection', (err) => {
    toFile('fatal', [err]);
    process.exit(1);
  });
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT ?? 5180);
const HOST = process.env.HOST ?? '0.0.0.0';
const DIST = join(ROOT, 'dist');
const DB_PATH = process.env.DB_PATH ?? join(ROOT, 'data', 'arcade.json');

/* ---------- 极简持久化：单文件 JSON，原子写，零原生依赖 ---------- */

function emptyDb() {
  return { version: 1, profiles: {}, progress: {}, settings: {}, scores: [] };
}

function loadDb() {
  try {
    if (!existsSync(DB_PATH)) return emptyDb();
    return { ...emptyDb(), ...JSON.parse(readFileSync(DB_PATH, 'utf8')) };
  } catch {
    return emptyDb();
  }
}

let db = loadDb();
let writeTimer = null;

function flush() {
  mkdirSync(dirname(DB_PATH), { recursive: true });
  const tmp = `${DB_PATH}.tmp`;
  writeFileSync(tmp, JSON.stringify(db), 'utf8');
  renameSync(tmp, DB_PATH);
}

function save() {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    writeTimer = null;
    try {
      flush();
    } catch (err) {
      console.error('[db] write failed', err);
    }
  }, 120);
}

const profileOf = (id) => {
  const p = db.progress[id];
  return p && typeof p === 'object' ? p : (db.progress[id] = {});
};

/* ---------- server ---------- */

const app = Fastify({ logger: false, bodyLimit: 512 * 1024 });

// 所有 HTML 响应（入口页 / SPA 回退 / 目录索引）一律 no-store：
// 手机浏览器曾缓存旧 index.html，导致改版后仍加载含黑圈的旧 JS/CSS。
app.addHook('onSend', async (req, reply, payload) => {
  const ct = String(reply.getHeader('content-type') || '');
  if (ct.includes('text/html')) reply.header('cache-control', 'no-store, must-revalidate');
  return payload;
});

app.get('/api/health', async () => ({ ok: true, uptime: Math.round(process.uptime()) }));

// 当前入口 JS 的构建 hash。前端据此判断自己是否是缓存的旧版本。
app.get('/api/version', async (req, reply) => {
  reply.header('cache-control', 'no-store');
  try {
    const html = readFileSync(join(DIST, 'index.html'), 'utf8');
    const m = html.match(/\/assets\/index-([A-Za-z0-9_-]+)\.js/);
    return { hash: m ? m[1] : '' };
  } catch {
    return { hash: '' };
  }
});

app.get('/api/config', async () => ({
  title: '七巧游戏厅',
  games: [
    'tangram',
    'sudoku',
    'sort-home',
    'memory',
    'opposite',
    'whisper',
    'story',
    'huddle',
    'pattern',
    'path',
    'balance',
    'patch',
    'relations',
    'emotion',
  ],
  defaultTheme: 'light',
}));

app.get('/api/levels/:gameId', async (req, reply) => {
  const { gameId } = req.params;
  if (!/^[a-z0-9-]+$/.test(gameId)) return reply.code(400).send({ error: 'bad gameId' });
  const file = join(DIST, 'levels', `${gameId}.json`);
  if (!existsSync(file)) return reply.code(404).send({ error: 'no level pack' });
  reply.header('cache-control', 'no-cache');
  return reply.send(readFileSync(file, 'utf8'));
});

app.get('/api/progress/:profileId', async (req) => {
  return profileOf(req.params.profileId);
});

app.put('/api/progress/:profileId/:gameId', async (req, reply) => {
  const { profileId, gameId } = req.params;
  const body = req.body ?? {};
  const { levelId, stars, bestMs, bestSteps } = body;
  if (!levelId || typeof stars !== 'number') return reply.code(400).send({ error: 'bad payload' });
  const p = profileOf(profileId);
  const game = (p[gameId] ??= {});
  const prev = game[levelId];
  const next = {
    stars: Math.max(stars, prev?.stars ?? 0),
    bestMs:
      prev && prev.bestMs > 0 && bestMs > 0 ? Math.min(prev.bestMs, bestMs) : bestMs || prev?.bestMs || 0,
    bestSteps:
      prev && prev.bestSteps > 0 && bestSteps > 0
        ? Math.min(prev.bestSteps, bestSteps)
        : bestSteps || prev?.bestSteps || 0,
    clearedAt: Date.now(),
  };
  game[levelId] = next;
  if (stars >= 3 && bestMs > 0) {
    db.scores.push({ profileId, gameId, levelId, stars, ms: bestMs, at: Date.now() });
    if (db.scores.length > 5000) db.scores = db.scores.slice(-4000);
  }
  save();
  return { ok: true, entry: next };
});

app.delete('/api/progress/:profileId/:gameId', async (req) => {
  const p = profileOf(req.params.profileId);
  delete p[req.params.gameId];
  save();
  return { ok: true };
});

app.post('/api/profiles', async (req, reply) => {
  const { id, nickname } = req.body ?? {};
  if (!id) return reply.code(400).send({ error: 'missing id' });
  db.profiles[id] = {
    nickname: String(nickname ?? '').slice(0, 24),
    lastSeenAt: Date.now(),
    createdAt: db.profiles[id]?.createdAt ?? Date.now(),
  };
  save();
  return { ok: true };
});

app.put('/api/settings', async (req) => {
  const { profileId, settings } = req.body ?? {};
  if (profileId) db.settings[profileId] = settings ?? {};
  save();
  return { ok: true };
});

app.get('/api/leaderboard/:gameId/:levelId', async (req) => {
  const { gameId, levelId } = req.params;
  const rows = db.scores
    .filter((s) => s.gameId === gameId && s.levelId === levelId)
    .sort((a, b) => a.ms - b.ms)
    .slice(0, 20)
    .map((s, i) => ({
      rank: i + 1,
      nickname: db.profiles[s.profileId]?.nickname || '匿名玩家',
      ms: s.ms,
    }));
  return { rows };
});

/* ---------- 静态资源 + SPA 回退 ---------- */

if (existsSync(DIST)) {
  app.register(fastifyStatic, {
    root: DIST,
    index: ['index.html'],
    setHeaders(res, path) {
      // index.html 用 no-store：手机浏览器不得缓存入口页，刷新即拿到最新 hash 资源，
      // 避免改版后仍加载旧版（旧版拖拽有大黑圈）。带哈希的产物可长缓存。
      if (path.endsWith('index.html')) res.setHeader('cache-control', 'no-store, must-revalidate');
      // 口令音频文件名固定（stand.wav…），重新合成后要能让客户端立刻拿到新声音，同样走协商缓存
      else if (path.includes('levels') || /[\\/]audio[\\/]/.test(path)) res.setHeader('cache-control', 'no-cache');
      else res.setHeader('cache-control', 'public, max-age=31536000, immutable');
    },
  });
} else {
  console.warn('[warn] dist/ 不存在，先运行 npm run build');
}

app.setNotFoundHandler((req, reply) => {
  if (req.raw.url?.startsWith('/api/')) return reply.code(404).send({ error: 'not found' });
  const indexFile = join(DIST, 'index.html');
  if (existsSync(indexFile)) {
    reply.header('cache-control', 'no-store, must-revalidate');
    reply.type('text/html').send(readFileSync(indexFile, 'utf8'));
    return;
  }
  reply.code(503).type('text/html').send('<h1>尚未构建</h1><p>请先运行 npm run build</p>');
});

/* ---------- 启动 ---------- */

function lanAddresses() {
  const out = [];
  const nets = networkInterfaces();
  for (const [name, list] of Object.entries(nets)) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) out.push({ name, address: net.address });
    }
  }
  return out;
}

await app.listen({ port: PORT, host: HOST });

const addrs = lanAddresses();
console.log('\n  七巧游戏厅 · Tangram Arcade\n');
for (const a of addrs) console.log(`  → http://${a.address}:${PORT}   (${a.name})`);
console.log(`  → http://localhost:${PORT}\n`);
if (addrs[0]) {
  const lanUrl = `http://${addrs[0].address}:${PORT}`;
  qrcode.generate(lanUrl, { small: true });
  const qrPath = join(ROOT, 'lan-qr.png');
  try {
    await QRCode.toFile(qrPath, lanUrl, {
      width: 600,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });
    console.log(`  二维码图片：${qrPath}`);
  } catch (err) {
    console.warn(`  [warn] 二维码图片生成失败：${err.message}`);
  }
  console.log('  手机扫码即可加入（需同一 Wi-Fi）\n');
}
console.log(`  数据文件：${DB_PATH}`);
console.log('  Ctrl+C 退出\n');
