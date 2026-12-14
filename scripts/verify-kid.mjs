/** 验证小朋友关卡：列表、托盘只发子集块、放上画布后托盘消失、通关判定 */
const PORT = 9334;
const APP = 'http://127.0.0.1:5180';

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
  if (r.result?.exceptionDetails) return { err: r.result.exceptionDetails.text };
  return r.result?.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mouse = (type, x, y) =>
  send('Input.dispatchMouseEvent', {
    type,
    x,
    y,
    button: 'left',
    buttons: type === 'mouseReleased' ? 0 : 1,
    clickCount: 1,
    pointerType: 'mouse',
  });
const fs = await import('node:fs');
const shot = async (f) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(f, Buffer.from(r.result.data, 'base64'));
};

await send('Runtime.enable');
await send('Page.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setDeviceMetricsOverride', {
  width: 390,
  height: 844,
  deviceScaleFactor: 2,
  mobile: true,
  screenWidth: 390,
  screenHeight: 844,
});

// 关卡列表
await send('Page.navigate', { url: 'about:blank' });
await sleep(250);
await send('Page.navigate', { url: `${APP}/#/g/tangram` });
await sleep(2500);
await shot('shots/kid-list.png');
console.log('列表卡片数 =', await ev(`document.querySelectorAll('button[aria-label^="第"]').length`));
console.log('前 8 张卡片 =', JSON.stringify(await ev(`[...document.querySelectorAll('button[aria-label^="第"]')].slice(0,8).map(b=>b.innerText.replace(/\\n/g,' '))`)));

// 进入第 1 关（小朋友关卡）
await send('Page.navigate', { url: 'about:blank' });
await sleep(250);
await send('Page.navigate', { url: `${APP}/#/g/tangram/play/tangram-kid-01` });
await sleep(2500);
console.log('标题 =', await ev(`document.querySelector('h1')?.textContent`));
console.log('副标题 =', await ev(`[...document.querySelectorAll('p')].map(p=>p.textContent).find(t=>t.includes('关'))`));
console.log('托盘块数 =', await ev(`document.querySelectorAll('[data-thumb]').length`));
console.log('托盘计数 =', await ev(`[...document.querySelectorAll('span')].map(s=>s.textContent).filter(t=>t&&t.includes('已放置')).join()`));
await shot('shots/kid-1-idle.png');

// 从托盘拖第一块到画布中心
const geom = await ev(`(() => {
  const el = document.querySelector('[data-thumb]');
  const b = document.querySelector('svg[role=application]').getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { tx: r.left + r.width/2, ty: r.top + r.height/2, bx: b.left + b.width/2, by: b.top + b.height/2 };
})()`);
await mouse('mousePressed', geom.tx, geom.ty);
await sleep(80);
for (const t of [0.35, 0.7, 1]) {
  await mouse('mouseMoved', geom.tx + (geom.bx - geom.tx) * t, geom.ty + (geom.by - geom.ty) * t);
  await sleep(90);
}
await mouse('mouseReleased', geom.bx, geom.by);
await sleep(600);
console.log('放上一块后托盘块数 =', await ev(`document.querySelectorAll('[data-thumb]').length`));
console.log('托盘计数 =', await ev(`[...document.querySelectorAll('span')].map(s=>s.textContent).filter(t=>t&&t.includes('已放置')).join()`));
console.log('画布块数 =', await ev(`document.querySelectorAll('svg[role=application] [data-piece]').length`));
await shot('shots/kid-2-one-placed.png');

// 点提示，把剩下的块补上 —— 应自动判定通关
for (const _ of [1, 2, 3]) {
  await ev(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('提示')); b&&b.click(); })()`);
  await sleep(700);
}
console.log('通关浮层 =', await ev(`document.body.innerText.includes('恭喜') || document.body.innerText.includes('过关') || document.body.innerText.includes('完成')`));
console.log('浮层文本 =', await ev(`document.querySelector('[role=dialog]')?.innerText?.replace(/\\n/g,' / ') ?? null`));
await shot('shots/kid-3-solved.png');

// 顺手检查一个 3 块关卡
await send('Page.navigate', { url: 'about:blank' });
await sleep(250);
await send('Page.navigate', { url: `${APP}/#/g/tangram/play/tangram-kid-07` });
await sleep(2200);
console.log('kid-07 标题 =', await ev(`document.querySelector('h1')?.textContent`), '托盘块数 =', await ev(`document.querySelectorAll('[data-thumb]').length`));
await shot('shots/kid-4-three.png');
ws.close();
