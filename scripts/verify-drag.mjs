// 验证：真实移动视口 + 真实触摸，分别截「从托盘拖出中」「画布上已放置块拖动中」
const PORT = 9334;
const APP = 'http://127.0.0.1:5180';
const W = Number(process.env.W || 390);
const H = Number(process.env.H || 844);

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
const pend = new Map();
let seq = 0;
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) {
    pend.get(m.id)(m);
    pend.delete(m.id);
  }
});
await new Promise((r) => ws.addEventListener('open', r));
const send = (method, params = {}) =>
  new Promise((r) => {
    const id = ++seq;
    pend.set(id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 用鼠标事件驱动：它同样会派发 pointerdown/move/up，而且位移一定生效
// （CDP 的 dispatchTouchEvent 只产生 touch 事件，不产生 pointermove）
const touch = (type, x, y) =>
  send('Input.dispatchMouseEvent', {
    type: type === 'touchStart' ? 'mousePressed' : type === 'touchMove' ? 'mouseMoved' : 'mouseReleased',
    x,
    y,
    button: 'left',
    buttons: type === 'touchEnd' ? 0 : 1,
    clickCount: 1,
    pointerType: 'mouse',
  });
const shot = async (file) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  const fs = await import('node:fs');
  fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
};

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width: W,
  height: H,
  deviceScaleFactor: 3,
  mobile: process.env.MOBILE !== '0',
  screenWidth: W,
  screenHeight: H,
});
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

// 必须先把文档弄走再回来：Page.navigate 到「只差 hash 的同一 URL」不会重新加载文档，
// 会一直停在上一版构建上（这正是「刷新了黑圆还在」的隐藏原因）。
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: 'about:blank' });
await sleep(300);
await send('Page.navigate', { url: `${APP}/#/g/tangram/play/tangram-004` });
await sleep(200);
await sleep(2600);
await shot(`shots/n1-idle${process.env.TAG || ''}.png`);

// --- 场景 A：从托盘拖出，停在画布中 ---
const g = await ev(`(() => {
  const el = document.querySelector('[data-thumb]');
  const b = document.querySelector("svg[role=application]").getBoundingClientRect();
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { tx: r.left + r.width/2, ty: r.top + r.height/2, bx: b.left + b.width*0.45, by: b.top + b.height*0.5 };
})()`);
console.log('geom =', JSON.stringify(g));
await touch('touchStart', g.tx, g.ty);
await sleep(120);
for (const t of [0.25, 0.5, 0.75, 1]) {
  await touch('touchMove', g.tx + (g.bx - g.tx) * t, g.ty + (g.by - g.ty) * t);
  await sleep(90);
}
await sleep(350);
await shot(`shots/n2-tray-drag${process.env.TAG || ''}.png`);
console.log('tray-drag: pieceG =', await ev(`(() => {
  const el = document.querySelector('svg[role=application] [data-piece]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
})()`));
await touch('touchEnd', g.bx, g.by);
await sleep(700);
await shot(`shots/n3-placed${process.env.TAG || ''}.png`);
console.log('placed =', await ev(`document.querySelectorAll('svg[role=application] [data-piece]').length`));
console.log('tray text =', await ev(`[...document.querySelectorAll('span')].map(s=>s.textContent).filter(t=>t && t.includes('/7')).join(' | ')`));

// --- 场景 B：拖画布上已有的块 ---
const p = await ev(`(() => {
  const el = document.querySelector('svg[role=application] [data-piece]');
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width/2, y: r.top + r.height/2 };
})()`);
await touch('touchStart', p.x, p.y);
await sleep(120);
for (const d of [12, 34, 58, 82]) {
  await touch('touchMove', p.x + d, p.y - d * 0.3);
  await sleep(90);
}
await sleep(350);
await shot(`shots/n4-board-drag${process.env.TAG || ''}.png`);

// 拖动中检查：还有没有带 opacity / 滤镜 / 巨型元素的东西
const bad = await ev(`(() => {
  const out = [];
  for (const el of document.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const isSvg = el.ownerSVGElement || el.tagName.toLowerCase() === 'svg';
    const risky = cs.opacity !== '1' || cs.filter !== 'none' || cs.mixBlendMode !== 'normal';
    const huge = r.width > 700 || r.height > 700;
    if ((isSvg && risky) || (huge && el.tagName.toLowerCase() !== 'body' && el.tagName.toLowerCase() !== 'html')) {
      out.push({ tag: el.tagName.toLowerCase(), cls: (el.getAttribute('class')||'').slice(0,40), op: cs.opacity, filt: cs.filter, size: [Math.round(r.width), Math.round(r.height)] });
    }
  }
  return out.slice(0, 8);
})()`);
console.log('risky elements =', JSON.stringify(bad));

const previewCount = await ev(`document.querySelectorAll('svg[role=application] polygon[stroke-dasharray]').length`);
console.log('preview polygons =', previewCount);

await touch('touchEnd', p.x + 82, p.y - 82 * 0.3);
await sleep(500);
await shot(`shots/n5-dropped${process.env.TAG || ''}.png`);
console.log('after-drop pieces =', await ev(`document.querySelectorAll('svg[role=application] [data-piece]').length`));
console.log('tray text =', await ev(`[...document.querySelectorAll('span')].map(s=>s.textContent).filter(t=>t && t.includes('/7')).join(' | ')`));
ws.close();
