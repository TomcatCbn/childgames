/**
 * 拖拽手感自检（CDP 合成真实 PointerEvent）：
 *  1) 从块的「边角」抓取并拖动，落位后质心位移应等于指针位移（抓取点偏移生效，块不跳到手指下方）
 *  2) 拖动过程中画布上出现落位预览虚影
 *  3) ghost 视野按外接圆计算（旋转不裁切）——检查 ghost 尺寸 >= 外接圆直径*scale
 * 用法：先启动 Edge --remote-debugging-port=9334 打开关卡页，再 node scripts/test-drag.mjs
 */
const PORT = Number(process.env.CDP_PORT ?? 9334);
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
// 固定视口：无头浏览器默认视口很矮，托盘格会塌成 0 高，导致找不到积木
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });

const TARGET = 'http://127.0.0.1:5180/#/g/tangram/play/tangram-005';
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
  console.error('页面未就绪');
  process.exit(1);
}

const SCRIPT = `(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const out = { steps: [], errors: [] };
  const pe = (type, x, y, id) => new PointerEvent(type, {
    pointerId: id, clientX: x, clientY: y, bubbles: true, cancelable: true,
    pointerType: 'touch', isPrimary: id === 1, button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
  });

  const boardEl = () => document.querySelector('svg[role="application"]');
  const pieceEl = () => document.querySelector('svg[role="application"] [data-piece]');
  // 用视觉包围盒中心测量，不解析 transform（更贴近"块有没有跳"的直观判断）
  const center = () => {
    const el = pieceEl();
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  };

  // --- 1. 点击托盘放一块到画布 ---
  const trayBtn = document.querySelector('[data-thumb][aria-label*="点击放入画布"]');
  if (!trayBtn) { out.errors.push('找不到托盘按钮'); return out; }
  trayBtn.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:0}));
  await sleep(300);
  const t0 = center();
  if (!t0) { out.errors.push('块未出现在画布'); return out; }

  const svg = boardEl();
  const scale = svg.getScreenCTM().a; // 世界单位 -> 屏幕像素
  const cx = t0[0];
  const cy = t0[1];

  // --- 2. 从块的「右上角」抓取（非质心），制造非零 grab 偏移 ---
  const grabPx = { x: 42, y: -26 };
  const gx = cx + grabPx.x;
  const gy = cy + grabPx.y;
  const dx = 150, dy = 40; // 指针位移

  pieceEl().dispatchEvent(pe('pointerdown', gx, gy, 1));
  await sleep(60);
  window.dispatchEvent(pe('pointermove', gx + dx * 0.5, gy + dy * 0.5, 1));
  await sleep(80);
  window.dispatchEvent(pe('pointermove', gx + dx, gy + dy, 1));
  await sleep(140);

  // 拖动中：落位预览应出现；ghost 尺寸应 >= 外接圆直径*scale
  const previewCount = document.querySelectorAll('.drop-preview').length;
  // 新架构：没有浮层，拖动中的块就是画布里那块本体，直接跟手
  const g = document.querySelector('svg[role=application] [data-piece]');
  const r = g.getBoundingClientRect();
  const liveCenter = [r.left + r.width / 2, r.top + r.height / 2];
  out.steps.push({ phase: '拖动中', previewCount, liveCenter, pointer: [gx + dx, gy + dy], scale });

  window.dispatchEvent(pe('pointerup', gx + dx, gy + dy, 1));
  await sleep(280);

  const t1 = center();
  out.steps.push({ phase: '落位', t0, t1, pointerDelta: [dx, dy], grabPx });
  return out;
})()`;

const res = await ev(SCRIPT);
console.log(JSON.stringify(res, null, 2));

const dragging = res?.steps?.find((s) => s.phase === '拖动中') ?? {};
const landed = res?.steps?.find((s) => s.phase === '落位') ?? {};
let fail = 0;
const check = (name, cond, detail) => {
  console.log((cond ? 'PASS  ' : 'FAIL  ') + name + '  ' + detail);
  if (!cond) fail++;
};

check('拖动中显示落位预览', dragging.previewCount === 1, `preview 元素数=${dragging.previewCount}`);
if (dragging.liveCenter && dragging.pointer) {
  const moveErr = Math.hypot(
    dragging.liveCenter[0] - dragging.pointer[0],
    dragging.liveCenter[1] - dragging.pointer[1],
  );
  // 块中心应落在指针附近（含抓取偏移，故允许几十 px）
  check('拖动中积木本体跟手（无浮层）', moveErr < 90, `中心与指针距离=${moveErr.toFixed(0)}px`);
}

if (landed.t0 && landed.t1) {
  const actual = [landed.t1[0] - landed.t0[0], landed.t1[1] - landed.t0[1]];
  // 正确：块中心位移 == 指针位移 (dx,dy)；若不做 grab 补偿，中心会跳到手指下，多出 grabPx 偏移
  const expected = landed.pointerDelta;
  const err = Math.hypot(actual[0] - expected[0], actual[1] - expected[1]);
  const grabMag = Math.hypot(landed.grabPx.x, landed.grabPx.y);
  // 吸附会把块拉到网格点，允许一定误差；但必须远小于 grab 偏移（否则说明发生了跳变）
  check(
    '抓取点偏移生效（块不跳到手指下方）',
    err < grabMag * 0.6,
    `实际Δ=${actual.map((v) => v.toFixed(0))} 期望Δ=${expected.map((v) => v.toFixed(0))} 误差=${err.toFixed(0)}px 抓取偏移=${grabMag.toFixed(0)}px`,
  );
}

if (res?.errors?.length) console.log('页面内错误:', res.errors);
process.exit(fail ? 1 : 0);
