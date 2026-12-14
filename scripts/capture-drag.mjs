/** 在真实浏览器里抓住一块拖到半空，保持拖动状态并截图，用于目视检查落位预览 */
const PORT = 9334;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && String(t.url).includes('5180'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
const pending = new Map();
let seq = 0;
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
await new Promise((r) => ws.addEventListener('open', r));
const send = (method, params = {}) => new Promise((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  return r.result?.result?.value;
};
await send('Runtime.enable');
await send('Page.enable');

// 重新加载关卡页，保证干净状态
await send('Page.navigate', { url: 'about:blank' });
await sleep(400);
await send('Page.navigate', { url: 'http://127.0.0.1:5180/#/g/tangram/play/tangram-004' });
for (let i = 0; i < 40; i++) { if (await ev('document.querySelectorAll("[data-thumb]").length') === 7) break; await sleep(300); }
await sleep(600);

await ev(`(() => {
  const buttons = [...document.querySelectorAll('[data-thumb][aria-label*="点击放入画布"]')];
  // 放大三角（面积 4 份）：它是第一块
  const big = buttons.find(b => b.getAttribute('aria-label').includes('面积 4'));
  (big || buttons[0]).dispatchEvent(new MouseEvent('click',{bubbles:true,detail:0}));
})()`);
await sleep(400);

// 抓住块拖到画布中偏右上处并保持（不 pointerup）
await ev(`(() => {
  const el = document.querySelector('svg[role="application"] [data-piece]');
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width/2, cy = r.top + r.height/2;
  const pe = (type,x,y) => new PointerEvent(type,{pointerId:1,clientX:x,clientY:y,bubbles:true,cancelable:true,pointerType:'touch',isPrimary:true,button:0,buttons:type==='pointerup'?0:1});
  el.dispatchEvent(pe('pointerdown',cx,cy));
  window.__dragFrom = [cx,cy];
})()`);
// 等 React 注册 window 监听器后再移动（真实用户拖动是连续的，无此竞态）
await sleep(200);
await ev(`(() => {
  const [cx,cy] = window.__dragFrom;
  const pe = (type,x,y) => new PointerEvent(type,{pointerId:1,clientX:x,clientY:y,bubbles:true,cancelable:true,pointerType:'touch',isPrimary:true,button:0,buttons:1});
  window.dispatchEvent(pe('pointermove',cx+60,cy-30));
})()`);
await sleep(120);
await ev(`(() => {
  const [cx,cy] = window.__dragFrom;
  const pe = (type,x,y) => new PointerEvent(type,{pointerId:1,clientX:x,clientY:y,bubbles:true,cancelable:true,pointerType:'touch',isPrimary:true,button:0,buttons:1});
  window.dispatchEvent(pe('pointermove',cx+130,cy-70));
})()`);
await sleep(500);

const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
const fs = await import('node:fs');
fs.writeFileSync('shots/drag-preview.png', Buffer.from(shot.result.data, 'base64'));
console.log('saved shots/drag-preview.png');
ws.close();
