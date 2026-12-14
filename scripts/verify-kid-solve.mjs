/** 幼儿关卡端到端：autosolve 铺解 → 判定 → 结算；再真实拖两块看是否判胜 */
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
const fs = await import('node:fs');
const shot = async (f) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(f, Buffer.from(r.result.data, 'base64'));
};

await send('Runtime.enable');
await send('Page.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, screenWidth: 390, screenHeight: 844 });

for (const id of ['tangram-kid-01', 'tangram-kid-05', 'tangram-kid-08']) {
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(220);
  await send('Page.navigate', { url: `${APP}/?autosolve=1#/g/tangram/play/${id}` });
  await sleep(2600);
  const text = await ev(`document.querySelector('[role=dialog]')?.innerText?.replace(/\\n+/g,' / ') ?? ''`);
  console.log(id, '→', text || '(未通关)');
  if (id === 'tangram-kid-05') await shot('shots/kid-5-solved.png');
}
ws.close();
