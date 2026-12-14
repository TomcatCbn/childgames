const PORT = 9334; const APP = 'http://127.0.0.1:5180';
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
const pend = new Map(); let seq = 0;
ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
await new Promise((r) => ws.addEventListener('open', r));
const send = (m, p = {}) => new Promise((r) => { const id = ++seq; pend.set(id, r); ws.send(JSON.stringify({ id, method: m, params: p })); });
const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); return r.result?.exceptionDetails ? { err: r.result.exceptionDetails.text } : r.result?.result?.value; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mv = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1, clickCount: 1 });
const dn = (x, y) => send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
const up = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
const fs = await import('node:fs');
const shot = async (f) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(f, Buffer.from(r.result.data, 'base64')); };
await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, screenWidth: 390, screenHeight: 844 });
await send('Page.navigate', { url: 'about:blank' }); await sleep(250);
await send('Page.navigate', { url: `${APP}/#/g/tangram/play/tangram-004` }); await sleep(2500);
console.log('build =', await ev(`document.querySelector('script[type=module]').src`));

const geom = await ev(`(() => {
  const el = document.querySelector('[data-thumb]');
  const b = document.querySelector("svg[role=application]").getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { tx: r.left + r.width/2, ty: r.top + r.height/2, bx: b.left + b.width*0.5, by: b.top + b.height*0.5, bBottom: b.bottom };
})()`);

// A) 从托盘按下，只移动一点点，停在托盘上（画布外）
await dn(geom.tx, geom.ty);
await sleep(80);
await mv(geom.tx + 10, geom.ty - 40);
await sleep(120);
await mv(geom.tx + 20, geom.ty - 90);
await sleep(300);
await shot('shots/c1-tray-outside.png');
console.log('A) 指针在托盘时画布内积木数 =', await ev(`document.querySelectorAll('svg[role=application] [data-piece]').length`));

// B) 一路拖到画布外（顶部标题区）再松手 -> 应取消
await mv(geom.tx + 20, 20);
await sleep(200);
await up(geom.tx + 20, 20);
await sleep(500);
console.log('B) 画布外松手后积木数 =', await ev(`document.querySelectorAll('svg[role=application] [data-piece]').length`),
            '托盘计数 =', await ev(`[...document.querySelectorAll('span')].map(s=>s.textContent).filter(t=>t&&t.includes('/7')).join()`));
await shot('shots/c2-cancel-outside.png');

// C) 正常拖入画布并松手
await dn(geom.tx, geom.ty);
await sleep(80);
for (const t of [0.4, 0.8, 1]) { await mv(geom.tx + (geom.bx-geom.tx)*t, geom.ty + (geom.by-geom.ty)*t); await sleep(90); }
await up(geom.bx, geom.by);
await sleep(600);
console.log('C) 落位后积木数 =', await ev(`document.querySelectorAll('svg[role=application] [data-piece]').length`),
            '托盘计数 =', await ev(`[...document.querySelectorAll('span')].map(s=>s.textContent).filter(t=>t&&t.includes('/7')).join()`));

// D) 单击画布上的块 -> 选中手柄
const pc = await ev(`(() => { const r = document.querySelector('svg[role=application] [data-piece]').getBoundingClientRect(); return [r.left + r.width/2, r.top + r.height/2]; })()`);
await dn(pc[0], pc[1]); await sleep(60); await up(pc[0], pc[1]);
await sleep(400);
await shot('shots/c3-selected.png');
console.log('D) 选中=' , await ev(`document.querySelector('svg[role=application] [data-selected=true]')?.getAttribute('data-piece') ?? null`));

// E) 双击 -> 旋转 45°
const before = await ev(`document.querySelector('svg[role=application] [data-piece]').getAttribute('transform')`);
await dn(pc[0], pc[1]); await sleep(50); await up(pc[0], pc[1]);
await sleep(120);
await dn(pc[0], pc[1]); await sleep(50); await up(pc[0], pc[1]);
await sleep(400);
const after = await ev(`document.querySelector('svg[role=application] [data-piece]').getAttribute('transform')`);
console.log('E) 双击前=', before, '\n   双击后=', after);
await shot('shots/c4-dblclick.png');
ws.close();
