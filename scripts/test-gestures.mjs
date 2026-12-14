/**
 * 手势自检：用 CDP 在真实浏览器里合成 PointerEvent，验证
 *   1) 双击块 = 顺时针 45°
 *   2) 双指捏住转 90° = 松手后吸附到 45° 网格
 * 用法：先启动 Edge 带 --remote-debugging-port=9333 打开关卡页，再 node scripts/test-gestures.mjs
 */
const PORT = Number(process.env.CDP_PORT ?? 9333);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let page = null;
for (let i = 0; i < 40; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    const list = await res.json();
    page = list.find((t) => t.type === 'page' && String(t.url).includes('5180'));
    if (page) break;
  } catch {}
  await sleep(250);
}
if (!page) {
  console.error('未找到页面 target，请确认 Edge 已用 --remote-debugging-port=' + PORT + ' 打开关卡页');
  process.exit(1);
}

const ws = new WebSocket(page.webSocketDebuggerUrl);
const pending = new Map();
let seq = 0;
ws.addEventListener('message', (e) => {
  const msg = JSON.parse(e.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});
await new Promise((res, rej) => {
  ws.addEventListener('open', res);
  ws.addEventListener('error', rej);
});

function send(method, params = {}) {
  return new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  const ex = r.result?.exceptionDetails;
  if (ex) throw new Error('EVAL 失败: ' + (ex.exception?.description ?? JSON.stringify(ex)));
  return r.result?.result?.value;
}

await send('Runtime.enable');
await send('Page.enable');

const TARGET = 'http://127.0.0.1:5180/#/g/tangram/play/tangram-005';
// 先退到空白页再进，确保是全新加载（同 URL 的 hash 变化不会重载）
await send('Page.navigate', { url: 'about:blank' });
await sleep(400);
await send('Page.navigate', { url: TARGET });

async function waitReady(maxMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    const n = await ev(`document.querySelectorAll('[data-thumb][aria-label*="点击放入画布"]').length`);
    if (n > 0) return true;
    await sleep(300);
  }
  return false;
}

if (!(await waitReady())) {
  const diag = await ev(
    `({ url: location.href, text: document.body ? document.body.innerText.slice(0, 300) : '' })`,
  );
  console.error('页面未就绪:', JSON.stringify(diag));
  process.exit(1);
}

const SCRIPT = `(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const out = { steps: [], errors: [] };

  const rotOf = () => {
    const el = document.querySelector('svg [data-piece][transform*="rotate"]');
    if (!el) return null;
    const m = el.getAttribute('transform').match(/rotate\\(([-0-9.]+)\\)/);
    return m ? Number(m[1]) : null;
  };
  const elOf = () => document.querySelector('svg [data-piece][transform*="rotate"]');

  const pe = (type, x, y, id) => new PointerEvent(type, {
    pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true,
    pointerType: 'touch', isPrimary: id === 1, button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
  });

  // --- 1. 从托盘放一块到画板 ---
  const trayBtn = document.querySelector('[data-thumb][aria-label*="点击放入画布"]');
  if (!trayBtn) { out.errors.push('找不到托盘按钮'); return out; }
  const who = trayBtn.getAttribute('aria-label');
  trayBtn.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:0}));
  await sleep(260);

  let el = elOf();
  if (!el) { out.errors.push('块没有出现在画板上'); return out; }
  out.steps.push({ phase: '放入', piece: who, rot: rotOf() });

  // --- 2. 双击 ---
  let rb = el.getBoundingClientRect();
  const cx = rb.left + rb.width / 2;
  const cy = rb.top + rb.height / 2;
  out.steps.push({ phase: '双击前', rot: rotOf(), at: [Math.round(cx), Math.round(cy)] });

  el.dispatchEvent(pe('pointerdown', cx, cy, 1));
  await sleep(90);
  el.dispatchEvent(pe('pointerup', cx, cy, 1));
  await sleep(90);
  el.dispatchEvent(pe('pointerdown', cx, cy, 1));
  await sleep(160);
  el.dispatchEvent(pe('pointerup', cx, cy, 1));
  await sleep(260);
  out.steps.push({ phase: '双击后', rot: rotOf() });

  // --- 3. 双指旋转 90° ---
  el = elOf();
  if (!el) { out.errors.push('双击后块消失'); return out; }
  rb = el.getBoundingClientRect();
  const bx = rb.left + rb.width / 2;
  const by = rb.top + rb.height / 2;
  const R = 45;
  const before = rotOf();

  el.dispatchEvent(pe('pointerdown', bx - R, by, 11));
  await sleep(90);
  el.dispatchEvent(pe('pointerdown', bx + R, by, 12));
  await sleep(90);
  window.dispatchEvent(pe('pointermove', bx, by - R, 11));
  await sleep(60);
  window.dispatchEvent(pe('pointermove', bx, by + R, 12));
  await sleep(160);
  const during = rotOf();

  window.dispatchEvent(pe('pointerup', bx, by + R, 12));
  await sleep(90);
  window.dispatchEvent(pe('pointerup', bx, by - R, 11));
  await sleep(320);

  out.steps.push({ phase: '双指中', rot: during });
  out.steps.push({ phase: '双指后', before, rot: rotOf() });

  return out;
})()`;

const res = await ev(SCRIPT);
console.log(JSON.stringify(res, null, 2));

// 断言
const st = res?.steps ?? [];
const get = (phase) => st.find((s) => s.phase === phase)?.rot ?? null;
const dblBefore = get('双击前');
const dblAfter = get('双击后');
const pinchBefore = st.find((s) => s.phase === '双指后')?.before ?? null;
const pinchAfter = get('双指后');

let fail = 0;
const check = (name, cond, detail) => {
  console.log((cond ? 'PASS  ' : 'FAIL  ') + name + '  ' + detail);
  if (!cond) fail++;
};

check('双击转 45°', dblAfter === dblBefore + 45, `${dblBefore} -> ${dblAfter}`);
check(
  '双指实时跟手（中途非 0 增量）',
  st.find((s) => s.phase === '双指中')?.rot !== pinchBefore,
  `${pinchBefore} -> ${st.find((s) => s.phase === '双指中')?.rot}`,
);
check(
  '双指松手吸附到 45° 网格',
  pinchAfter !== null && Math.abs(pinchAfter / 45 - Math.round(pinchAfter / 45)) < 1e-9,
  `${pinchBefore} -> ${pinchAfter}`,
);
check(
  '双指净转 90°',
  pinchAfter !== null && Math.abs(((((pinchAfter - pinchBefore) % 360) + 360) % 360) - 90) < 1e-9,
  `delta=${(((pinchAfter - pinchBefore) % 360) + 360) % 360}`,
);

if (res?.errors?.length) console.log('页面内错误:', res.errors);
process.exit(fail ? 1 : 0);
