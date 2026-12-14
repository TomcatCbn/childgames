/**
 * 端到端验证「图形数独」：列表 → 进关 → 真实点击填满 → 判定通关。
 * 用真实鼠标事件（Input.dispatchMouseEvent）而不是 DOM 里调函数，
 * 这样才能覆盖 React 的 onClick 与状态流转。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PORT = 9334;
const APP = 'http://127.0.0.1:5180';

const pack = JSON.parse(
  readFileSync(fileURLToPath(new URL('../games/sudoku/levels.json', import.meta.url)), 'utf8'),
);
const levelById = (id) => pack.levels.find((l) => l.id === id);

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
const pend = new Map();
let seq = 0;
const errors = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pend.has(m.id)) {
    pend.get(m.id)(m);
    pend.delete(m.id);
    return;
  }
  if (m.method === 'Runtime.exceptionThrown') {
    errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
    errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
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
const click = async (x, y) => {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
};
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

/** 读一次网格：每个格子的下标、中心坐标、是否题目给定 */
const readCells = () =>
  ev(`(() => {
    const cells = [...document.querySelectorAll('main button')].map((b) => {
      const m = b.getAttribute('aria-label').match(/第 (\\d) 行第 (\\d) 列/);
      const r = Number(m[1]) - 1, c = Number(m[2]) - 1;
      const rect = b.getBoundingClientRect();
      return { i: r * 4 + c, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, filled: !!b.querySelector('svg') };
    });
    const pal = [...document.querySelectorAll('button[aria-label^="选"]')].map((b) => {
      const rect = b.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    });
    return { cells, pal, size: cells.length, palSize: pal.length };
  })()`);

// ── 1. 大厅 ───────────────────────────────────────────────────────────
await send('Page.navigate', { url: 'about:blank' });
await sleep(250);
await send('Page.navigate', { url: `${APP}/#/` });
await sleep(2200);
console.log('大厅卡片数 =', await ev(`document.querySelectorAll('article').length`));
console.log('大厅标题 =', JSON.stringify(await ev(`[...document.querySelectorAll('h2')].map(h=>h.textContent)`)));
await shot('shots/sudoku-home.png');

// ── 2. 关卡列表 ───────────────────────────────────────────────────────
await send('Page.navigate', { url: 'about:blank' });
await sleep(250);
await send('Page.navigate', { url: `${APP}/#/g/sudoku` });
await sleep(2200);
const cardCount = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
console.log('数独关卡数 =', cardCount, cardCount === 24 ? '✓' : '✗ 期望 24');
console.log('前 4 张卡片 =', JSON.stringify(await ev(`[...document.querySelectorAll('button[aria-label^="第"]')].slice(0,4).map(b=>b.innerText.replace(/\\n/g,' '))`)));
const filters = await ev(`[...document.querySelectorAll('button[aria-pressed]')].map(b=>b.textContent).join('/')`);
console.log('难度筛选 =', filters);
await shot('shots/sudoku-list.png');

// ── 3. 第一关：真实点击填满 ────────────────────────────────────────────
async function solve(levelId, tag) {
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(250);
  await send('Page.navigate', { url: `${APP}/#/g/sudoku/play/${levelId}` });
  await sleep(2000);
  const level = levelById(levelId);
  console.log(`\n[${levelId}] 标题 =`, await ev(`document.querySelector('h1')?.textContent`));
  console.log(`[${levelId}] 规则提示 =`, JSON.stringify(await ev(`[...document.querySelectorAll('p')].map(p=>p.textContent).find(t=>t.includes('不能重复'))`)));
  const meta = await readCells();
  if (meta.size !== 16 || meta.palSize !== 4) {
    console.log(`[${levelId}] ✗ 网格异常`, meta.size, meta.palSize);
    return false;
  }
  await shot(`shots/sudoku-${tag}.png`);

  // 先点一下一个空格，看是否出现选中态
  const firstBlank = meta.cells.find((c) => !c.filled);
  await click(firstBlank.x, firstBlank.y);
  await sleep(180);
  const selectedOk = await ev(`!!document.querySelector('main button.border-secondary')`);
  console.log(`[${levelId}] 选格高亮 =`, selectedOk ? '✓' : '✗');
  // 把选中挪到题目给定的格子上，免得下一步「点调色板」直接落进刚才选中的空格
  const given = meta.cells.find((c) => c.filled);
  if (given) {
    await click(given.x, given.y);
    await sleep(120);
  }

  // 逐个空格：先点调色板图形，再点格子
  let placed = 0;
  for (let i = 0; i < 16; i++) {
    if (level.givens[i] >= 0) continue;
    const m = await readCells();
    const cell = m.cells.find((c) => c.i === i);
    const sym = m.pal[level.solution[i]];
    await click(sym.x, sym.y);
    await sleep(60);
    await click(cell.x, cell.y);
    await sleep(90);
    placed++;
  }
  console.log(`[${levelId}] 点击放入 ${placed} 次`);
  console.log(
    `[${levelId}] 剩余空格 =`,
    await ev(`[...document.querySelectorAll('header div')].map(d=>d.textContent).find(t=>/^剩 \\d+ 格$/.test(t)) ?? null`),
  );

  // 结算层
  const winText = await ev(`document.querySelector('[role="dialog"] h2')?.textContent ?? null`);
  console.log(`[${levelId}] 结算标题 =`, JSON.stringify(winText));
  const starLabel = await ev(
    `document.querySelector('[role="dialog"] [role="img"]')?.getAttribute('aria-label') ?? null`,
  );
  console.log(`[${levelId}] 星星 =`, JSON.stringify(starLabel));
  await shot(`shots/sudoku-${tag}-win.png`);
  return winText === '全填对了' && String(starLabel).startsWith('3');
}

const ok1 = await solve('sd-01', '01');
const ok24 = await solve('sd-24', '24');

// ── 4. 检查 / 提示 / 橡皮擦 ───────────────────────────────────────────
await send('Page.navigate', { url: 'about:blank' });
await sleep(250);
await send('Page.navigate', { url: `${APP}/#/g/sudoku/play/sd-10` });
await sleep(2000);
const lv10 = levelById('sd-10');
const m10 = await readCells();
const blank = m10.cells.find((c) => !c.filled);
const wrongSym = (lv10.solution[blank.i] + 1) % 4;
await click(m10.pal[wrongSym].x, m10.pal[wrongSym].y);
await sleep(60);
await click(blank.x, blank.y);
await sleep(200);
const conflictMarked = await ev(`!!document.querySelector('main button.border-danger')`);
console.log('\n放了错图形后是否有红色冲突 =', conflictMarked ? '✓' : '✗');
const msg = await ev(`[...document.querySelectorAll('p')].map(p=>p.textContent).find(t=>t.includes('这里有重复'))`);
console.log('冲突提示文案 =', JSON.stringify(msg));

// 同一个格再点一次（画笔仍是该图形）应被擦掉
await click(blank.x, blank.y);
await sleep(220);
console.log('同格再点一次后是否清空 =', await ev(`(() => {
  const b=[...document.querySelectorAll('main button')].find(x=>x.getAttribute('aria-label').includes('第 ${Math.floor(blank.i/4)+1} 行第 ${(blank.i%4)+1} 列'));
  return !b.querySelector('svg');
})()`));

// 提示按钮
const rem = () => ev(`[...document.querySelectorAll('header div')].map(d=>d.textContent).find(t=>/^剩 \\d+ 格$/.test(t)) ?? null`);
const hintBefore = await rem();
await ev(`[...document.querySelectorAll('button')].find(b=>b.textContent.includes('提示')).click()`);
await sleep(400);
const hintAfter = await rem();
const hintMsg = await ev(`[...document.querySelectorAll('p')].map(p=>p.textContent).find(t=>t.includes('能放')||t.includes('可以放'))`);
console.log('提示前/后空格 =', hintBefore, '→', hintAfter);
console.log('提示文案 =', JSON.stringify(hintMsg));
await shot('shots/sudoku-hint.png');

console.log('\n运行时报错 =', errors.length ? errors : '无');
console.log('\n结论：sd-01', ok1 ? '✓' : '✗', '| sd-24', ok24 ? '✓' : '✗');
ws.close();
