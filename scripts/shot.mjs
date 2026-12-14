/**
 * 通用截图调试脚本（CDP，无第三方依赖）
 * 用法: node scripts/shot.mjs <out.png> [--drag] [--w=1280] [--h=860] [--url=...]
 * --drag: 从积木盘拖出一块并保持拖动状态（不 pointerup）
 */
import fs from 'node:fs';

const PORT = 9334;
const args = process.argv.slice(2);
const out = args[0] || 'shots/shot.png';
const wantDrag = args.includes('--drag');
const arg = (k, d) => {
  const hit = args.find((a) => a.startsWith(`--${k}=`));
  return hit ? hit.split('=')[1] : d;
};
const width = Number(arg('w', 1280));
const height = Number(arg('h', 860));
const url = arg('url', 'http://127.0.0.1:5180/#/g/tangram/play/tangram-004');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
if (!page) throw new Error('no page target');
const ws = new WebSocket(page.webSocketDebuggerUrl);
const pending = new Map();
let seq = 0;
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
});
await new Promise((r) => ws.addEventListener('open', r));
const send = (method, params = {}) =>
  new Promise((r) => {
    const id = ++seq;
    pending.set(id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });
const ev = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) console.error('EVAL ERR', JSON.stringify(r.result.exceptionDetails.text));
  return r.result?.result?.value;
};

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', {
  width,
  height,
  deviceScaleFactor: 1,
  mobile: width < 700,
});

await send('Page.navigate', { url: 'about:blank' });
await sleep(300);
await send('Page.navigate', { url });
for (let i = 0; i < 40; i++) {
  const n = await ev('document.querySelectorAll("[data-thumb]").length');
  if (n === 7) break;
  await sleep(300);
}
await sleep(500);

if (wantDrag) {
  const pick = args.includes('--pick');
  if (pick) {
    // 先点一下第一块让它落到画布上（模拟「取出」），再做画布内的选中拖拽
    await ev(`(() => {
      const el = document.querySelector('[data-thumb]');
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
    })()`);
    await sleep(500);
    await ev(`(() => {
      const el = document.querySelector('svg[role="application"] [data-piece]');
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      window.__from = [cx, cy];
      window.__to = [cx + 90, cy + 50];
      const pe = (type, x, y, buttons) => new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, button: 0, buttons });
      el.dispatchEvent(pe('pointerdown', cx, cy, 1));
    })()`);
  } else {
    await ev(`(() => {
      const el = document.querySelector('[data-thumb]');
      const board = document.querySelector('svg[role="application"]');
      const r = el.getBoundingClientRect();
      const b = board.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      window.__from = [cx, cy];
      window.__to = [b.left + b.width * 0.5, b.top + b.height * 0.55];
      const pe = (type, x, y, buttons) => new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, button: 0, buttons });
      el.dispatchEvent(pe('pointerdown', cx, cy, 1));
    })()`);
  }
  await sleep(180);
  // 分步拖向目标，保持拖动状态
  for (const t of [0.25, 0.55, 0.8, 1]) {
    await ev(`(() => {
      const [fx, fy] = window.__from, [tx, ty] = window.__to;
      const x = fx + (tx - fx) * ${t}, y = fy + (ty - fy) * ${t};
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: true, button: 0, buttons: 1 }));
    })()`);
    await sleep(90);
  }
  await sleep(400);
}

const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
fs.mkdirSync('shots', { recursive: true });
fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log('saved', out);
ws.close();
