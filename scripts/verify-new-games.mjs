/**
 * 端到端验证「第二批六款游戏」：大厅 → 关卡列表 → 逐关点完 → 结算。
 * 用 CDP 驱动真实浏览器 + DOM click（按钮全部是普通 onClick，click() 与真实点击走同一条 React 路径），
 * 每个游戏断言：关卡数量、错误处理、通关判定、无运行时报错，并产出 shots/new-*.png 截图。
 *
 * 用法：node scripts/verify-new-games.mjs [--game=home,library,sort,memory,opposite,whisper,story,huddle,pattern,path,balance,patch,relations,emotion]
 * 需要：本地服务 5180 + 浏览器调试端口 9334
 */
import fs from 'node:fs';

const PORT = 9334;
const APP = 'http://127.0.0.1:5180';
const args = process.argv.slice(2);
const only = (() => {
  const hit = args.find((a) => a.startsWith('--game='));
  return hit ? hit.split('=')[1].split(',') : null;
})();
const want = (name) => !only || only.includes(name) || only.includes('all');

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
if (!page) throw new Error('no page target at CDP port');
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
  if (r.error) throw new Error(`CDP error: ${JSON.stringify(r.error)}`);
  if (r.result?.exceptionDetails) {
    throw new Error(
      `eval error: ${r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text} :: ${expr.slice(0, 140)}`,
    );
  }
  return r.result?.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (file) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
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

const stats = { pass: 0, fail: 0, fails: [] };
function check(cond, label) {
  if (cond) {
    stats.pass += 1;
    console.log('  ✓', label);
  } else {
    stats.fail += 1;
    stats.fails.push(label);
    console.log('  ✗', label);
  }
}

async function goto(hash) {
  await send('Page.navigate', { url: 'about:blank' });
  await sleep(220);
  await send('Page.navigate', { url: `${APP}/#/${hash}` });
  await sleep(1700);
}
const winTitle = () => ev(`document.querySelector('#win-title')?.textContent || ''`);
const mainText = () => ev(`document.querySelector('main')?.innerText || ''`);
const bodyText = () => ev(`document.body.innerText || ''`);

async function clickByText(text, exact = false) {
  return ev(`(() => {
    const b = [...document.querySelectorAll('button')].find((b) => ${
      exact ? `b.textContent.trim() === ${JSON.stringify(text)}` : `b.textContent.includes(${JSON.stringify(text)})`
    });
    if (!b) return false;
    b.click();
    return true;
  })()`);
}

/**
 * CDP 真实鼠标点击（带屏幕坐标，算用户手势）：用于验证「点一下出声」的音频播放。
 * 合成的 DOM click() 不产生手势，浏览器自动播放策略可能拒绝 audio.play()。
 */
async function realClickAria(prefix) {
  const pos = await ev(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || '').startsWith(${JSON.stringify(prefix)}));
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  })()`);
  if (!pos || pos.w < 2 || pos.h < 2) return false;
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pos.x, y: pos.y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
  return true;
}

/* ───────────────────────────── 大厅 ───────────────────────────── */
async function verifyHome() {
  console.log('\n== 大厅 ==');
  await goto('');
  await ev(`localStorage.clear()`);
  await goto('');
  const titles = await ev(`[...document.querySelectorAll('article h2')].map((h) => h.textContent)`);
  check(titles.length === 14, `大厅共 ${titles.length} 张卡片：${titles.join('、')}`);
  check(
    titles.join(',') ===
      '七巧板,图形数独,图形宝宝找家,翻翻乐,听做相反,悄悄话传声筒,故事接龙,图形抱团,规律小火车,小机器人回家,数字天平,补缺小工匠,谁和谁一对,心情小管家',
    '大厅顺序：七巧板 → 图形数独 → 第二批 6 款 → 第三批 6 款',
  );
  const sub = await ev(`document.querySelector('header p:nth-of-type(2)')?.textContent || ''`);
  check(sub.includes('14 款小游戏'), `大厅副标题已更新：${sub.trim()}`);
  await shot('shots/new-home.png');
}

/* ───────────────────────────── 图形宝宝找家 ───────────────────────────── */
const SORT = {
  'sort-01': 3,
  'sort-02': 6,
  'sort-03': 9,
  'sort-04': 6,
  'sort-05': 9,
  'sort-06': 8,
  'sort-07': 12,
  'sort-08': 9,
};

/** 选中等待区第一张卡并返回它的名字（圆形 / 红色 / 红色圆形…） */
const pickFirstSortCard = () =>
  ev(`(() => {
    const pool = [...document.querySelectorAll('main button')].find((b) => {
      const l = b.getAttribute('aria-label') || '';
      return l.endsWith('图形宝宝') || l.includes('图形宝宝，已选中');
    });
    if (!pool) return null;
    const l = pool.getAttribute('aria-label');
    const label = l.replace(/，已选中$/, '').replace(/图形宝宝$/, '');
    if (!l.includes('已选中')) pool.click();
    return label;
  })()`);

async function placeSortCard(label) {
  const wantLabel = `把图形宝宝送回${label}的家`;
  return ev(`(() => {
    const home = [...document.querySelectorAll('main button')].find((h) => h.getAttribute('aria-label') === ${JSON.stringify(wantLabel)});
    if (!home) return false;
    home.click();
    return true;
  })()`);
}

async function verifySort() {
  console.log('\n== 图形宝宝找家 ==');
  await goto('g/sort-home');
  const count = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
  check(count === 8, `关卡列表 ${count} 关`);
  const details = await ev(`[...document.querySelectorAll('button[aria-label^="第"]')].map((b) => b.innerText.replace(/\\n/g, ' '))`);
  console.log('   关卡：', details.slice(0, 3).join(' ｜ '), '…');

  for (const [id, cards] of Object.entries(SORT)) {
    await goto(`g/sort-home/play/${id}`);
    const poolCount = await ev(`[...document.querySelectorAll('main button')].filter((b) => {
      const l = b.getAttribute('aria-label') || '';
      return l.endsWith('图形宝宝') || l.includes('图形宝宝，已选中');
    }).length`);
    check(poolCount === cards, `${id} 图形宝宝数量 = ${poolCount}`);

    if (id === 'sort-01') await shot('shots/new-sorthome-start.png');
    if (id === 'sort-06') await shot('shots/new-sorthome-4homes.png');
    if (id === 'sort-08') await shot('shots/new-sorthome-9homes.png');

    if (id === 'sort-01') {
      // 故意放错两次：第一次给提示，第二次后（同一张卡错够 2 次）应该圈出正确的家
      const label = await pickFirstSortCard();
      await sleep(50);
      const wrongHome = await ev(`(() => {
        const homes = [...document.querySelectorAll('main button')].filter((b) => (b.getAttribute('aria-label') || '').startsWith('把图形宝宝送回'));
        const bad = homes.find((h) => h.getAttribute('aria-label') !== ${JSON.stringify('把图形宝宝送回')} + ${JSON.stringify(label)} + '的家');
        if (!bad) return null;
        const l = bad.getAttribute('aria-label');
        bad.click();
        return l;
      })()`);
      await sleep(160);
      const msg = await mainText();
      check(Boolean(wrongHome) && msg.includes('要找') && msg.includes(label), `放错时给出具体提示：它是${label}，要找「${label}」的家`);
      const stillThere = await ev(`[...document.querySelectorAll('main button')].filter((b) => {
        const l = b.getAttribute('aria-label') || '';
        return l.endsWith('图形宝宝') || l.includes('图形宝宝，已选中');
      }).length`);
      check(stillThere === 3, '放错不会把宝宝放走，仍留在等待区且保持选中');

      // 再错一次 → 应该出现高亮正确的家（accent 边框）
      await ev(`(() => {
        const homes = [...document.querySelectorAll('main button')].filter((b) => (b.getAttribute('aria-label') || '').startsWith('把图形宝宝送回'));
        const bad = homes.find((h) => h.getAttribute('aria-label') !== ${JSON.stringify('把图形宝宝送回')} + ${JSON.stringify(label)} + '的家');
        bad.click();
      })()`);
      await sleep(120);
      const hint = await ev(`(() => {
        const home = [...document.querySelectorAll('main button')].find((h) => h.getAttribute('aria-label') === ${JSON.stringify('把图形宝宝送回')} + ${JSON.stringify(label)} + '的家');
        return home ? home.className.includes('border-accent') : false;
      })()`);
      check(hint, '同一张卡错够两次后，正确的家被圈出来（支架）');

      const placed = await placeSortCard(label);
      await sleep(140);
      const left = await ev(`[...document.querySelectorAll('main button')].filter((b) => {
        const l = b.getAttribute('aria-label') || '';
        return l.endsWith('图形宝宝') || l.includes('图形宝宝，已选中');
      }).length`);
      check(placed && left === 2, '点对的家后，宝宝进入家里（等待区少一张）');
    }

    // 逐张放对直到通关
    for (let guard = 0; guard < 40; guard++) {
      if (await ev(`!!document.querySelector('#win-title')`)) break;
      const label = await pickFirstSortCard();
      if (!label) break;
      await sleep(25);
      const ok = await placeSortCard(label);
      if (!ok) break;
      await sleep(25);
    }
    await sleep(250);
    const title = await winTitle();
    check(title === '全部回家啦！', `${id} 通关：${title}`);
    if (id === 'sort-01') await shot('shots/new-sorthome-win.png');
  }
}

/* ───────────────────────────── 翻翻乐 ───────────────────────────── */
const MEMORY = { 'mem-01': 6, 'mem-02': 6, 'mem-03': 8, 'mem-04': 8, 'mem-05': 10, 'mem-06': 10 };

const memoryCards = () =>
  ev(`[...document.querySelectorAll('main button')].map((b, i) => ({ i, label: b.getAttribute('aria-label') || '' }))`);
const memClick = (i) => ev(`document.querySelectorAll('main button')[${i}].click()`);
const memFace = (i) =>
  ev(`(() => {
    const l = document.querySelectorAll('main button')[${i}].getAttribute('aria-label') || '';
    const m = l.match(/^翻开的图卡：(.+?)(?:，已配对)?$/);
    return m ? m[1] : null;
  })()`);

async function solveMemory(pairs) {
  const known = new Map();
  const matched = new Set();
  for (let guard = 0; guard < 300; guard++) {
    if (await ev(`!!document.querySelector('#win-title')`)) return true;
    const cards = await memoryCards();
    for (const c of cards) {
      const m = c.label.match(/^翻开的图卡：(.+?)(，已配对)?$/);
      if (m) known.set(c.i, m[1]);
      if (m && m[2]) matched.add(c.i);
    }
    const faceDown = cards.filter((c) => !matched.has(c.i) && /^还没翻开的图卡$/.test(c.label)).map((c) => c.i);
    const unknown = faceDown.filter((i) => !known.has(i));

    // 1) 已知的一对
    let pair = null;
    const knownPool = faceDown.filter((i) => known.has(i));
    for (let a = 0; a < knownPool.length && !pair; a++) {
      for (let b = a + 1; b < knownPool.length; b++) {
        if (known.get(knownPool[a]) === known.get(knownPool[b])) {
          pair = [knownPool[a], knownPool[b]];
          break;
        }
      }
    }
    if (pair) {
      await memClick(pair[0]);
      await sleep(70);
      await memClick(pair[1]);
      await sleep(680);
      continue;
    }
    // 2) 翻两张没见过的
    if (unknown.length >= 2) {
      await memClick(unknown[0]);
      await sleep(90);
      const f1 = await memFace(unknown[0]);
      if (f1) known.set(unknown[0], f1);
      await memClick(unknown[1]);
      await sleep(90);
      const f2 = await memFace(unknown[1]);
      if (f2) known.set(unknown[1], f2);
      await sleep(1120);
      continue;
    }
    break;
  }
  return ev(`!!document.querySelector('#win-title')`);
}

async function verifyMemory() {
  console.log('\n== 翻翻乐 ==');
  await goto('g/memory');
  const count = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
  check(count === 6, `关卡列表 ${count} 关`);
  const details = await ev(`[...document.querySelectorAll('button[aria-label^="第"]')].map((b) => b.innerText.replace(/\\n/g, ' '))`);
  console.log('   关卡：', details.slice(0, 2).join(' ｜ '), '…');

  for (const [id, pairs] of Object.entries(MEMORY)) {
    await goto(`g/memory/play/${id}`);
    const n = await ev(`document.querySelectorAll('main button').length`);
    check(n === pairs * 2, `${id} 卡片数量 = ${n}（${pairs} 对）`);
    if (id === 'mem-01') await shot('shots/new-memory-start.png');
    const ok = await solveMemory(pairs);
    await sleep(450);
    const title = await winTitle();
    check(ok && title === '全都配对啦！', `${id} 通关：${title}`);
    const stars = await ev(`document.querySelectorAll('[role="img"][aria-label$="星"]').length`);
    check(stars >= 1, `${id} 结算显示星级`);
    if (id === 'mem-01') await shot('shots/new-memory-win.png');
  }

  // 2 人轮流：翻不中一对后换玩家 2
  await goto('g/memory/play/mem-01');
  await ev(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '2 人').click()`);
  await sleep(350);
  check((await bodyText()).includes('轮到玩家 1'), '2 人模式：开局轮到玩家 1');
  let switched = false;
  for (let t = 0; t < 8 && !switched; t++) {
    const cards = await memoryCards();
    const open = cards.filter((c) => c.label === '还没翻开的图卡').map((c) => c.i);
    if (open.length < 2) break;
    await memClick(open[0]);
    await sleep(90);
    await memClick(open[1]);
    await sleep(1150);
    if ((await bodyText()).includes('轮到玩家 2')) switched = true;
  }
  check(switched, '2 人模式：翻不中一对后换玩家 2');
  const chips = await ev(`[...document.querySelectorAll('span')].map((s) => s.textContent).filter((t) => t && t.includes(' 对')).slice(0, 4)`);
  check(chips.length >= 2, `2 人模式显示双方得分：${chips.join(' / ')}`);
  await shot('shots/new-memory-2p.png');
}

/* ───────────────────────────── 听做相反 ───────────────────────────── */
const OPP = {
  'opp-01': { mode: 'same', rounds: 4 },
  'opp-02': { mode: 'same', rounds: 6 },
  'opp-03': { mode: 'same', rounds: 8 },
  'opp-04': { mode: 'same', rounds: 8 },
  'opp-05': { mode: 'opposite', rounds: 6 },
  'opp-06': { mode: 'opposite', rounds: 8 },
  'opp-07': { mode: 'opposite', rounds: 8 },
  'opp-08': { mode: 'opposite', rounds: 10 },
};
const OPPOSITE_MAP = {
  起立: '蹲下',
  蹲下: '起立',
  举起手: '放下手',
  放下手: '举起手',
  睁眼: '闭眼',
  闭眼: '睁眼',
  向左转: '向右转',
  向右转: '向左转',
  点点头: '摇摇头',
  摇摇头: '点点头',
};

const OPTION_BTNS = `[...document.querySelectorAll('main button')].filter((b) => /，按数字键 \\d+$/.test(b.getAttribute('aria-label') || ''))`;
const OPP_ID = {
  起立: 'stand',
  蹲下: 'squat',
  举起手: 'handsUp',
  放下手: 'handsDown',
  睁眼: 'eyesOpen',
  闭眼: 'eyesClosed',
  向左转: 'turnLeft',
  向右转: 'turnRight',
  点点头: 'nod',
  摇摇头: 'shake',
};
/** 记录页面里每次 HTMLMediaElement.play() 播放的路径（口令音频断言用） */
const installVoiceSpy = () =>
  ev(`(() => {
    if (!window.__voiceSpy) {
      window.__voiceSpy = true;
      const p = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        try { window.__playedVoice.push(new URL(this.src, location.href).pathname); } catch (e) {}
        window.__lastVoiceEl = this;
        return p.apply(this, arguments);
      };
    }
    window.__playedVoice = [];
    return true;
  })()`);
/**
 * 真实按键（CDP Input）而不是 DOM click()：合成 click 不算用户手势，浏览器自动播放策略会让 audio.play() 被拒。
 * 空格在准备页 = 开始本题，在答题页 = 再听一次。
 */
const pressSpace = async () => {
  const k = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 };
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, text: ' ' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
};

async function verifyOpposite() {
  console.log('\n== 听做相反 ==');
  // 预生成口令音频：10 条都要能被访问到（scripts/gen-voice.mjs 的产物）
  const missingAudio = [];
  for (const [label, aid] of Object.entries(OPP_ID)) {
    const res = await fetch(`${APP}/audio/opposite/${aid}.wav`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!res.ok || !(res.headers.get('content-type') || '').includes('audio') || buf.length < 8000) missingAudio.push(label);
  }
  check(missingAudio.length === 0, `10 条预生成口令音频可访问（${Object.keys(OPP_ID).join('、')}）`);
  await goto('g/opposite');
  const count = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
  check(count === 8, `关卡列表 ${count} 关`);
  const details = await ev(`[...document.querySelectorAll('button[aria-label^="第"]')].map((b) => b.innerText.replace(/\\n/g, ' '))`);
  console.log('   关卡：', details.slice(0, 2).join(' ｜ '), '…');

  for (const [id, cfg] of Object.entries(OPP)) {
    await goto(`g/opposite/play/${id}`);
    await installVoiceSpy();
    const ready = await mainText();
    check(
      ready.includes(cfg.mode === 'same' ? '听清楚，照着做' : '听清楚，做相反的'),
      `${id} 准备页：${cfg.mode === 'same' ? '正口令' : '反口令'}`,
    );

    let wrongTested = false;
    let voiceHits = 0;
    for (let r = 0; r < cfg.rounds; r++) {
      await pressSpace(); // 真实按键，播放才不会被自动播放策略拦下
      await sleep(200);
      const heard = await ev(`(() => {
        const b = [...document.querySelectorAll('main button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('再听一次口令：'));
        return b ? b.getAttribute('aria-label').replace('再听一次口令：', '') : null;
      })()`);
      const answer = cfg.mode === 'same' ? heard : OPPOSITE_MAP[heard];
      if (!answer) {
        check(false, `${id} 第 ${r + 1} 题读不到口令（heard=${heard}）`);
        break;
      }
      const played = (await ev(`window.__playedVoice || []`)) || [];
      if (played[played.length - 1] === `/audio/opposite/${OPP_ID[heard]}.wav`) voiceHits += 1;
      // 正口令 / 反口令各测一次「选错」的反馈
      if (!wrongTested && (id === 'opp-01' || id === 'opp-05')) {
        wrongTested = true;
        const wrongLabel = await ev(`(() => {
          const w = ${OPTION_BTNS}.find((b) => !(b.getAttribute('aria-label') || '').startsWith(${JSON.stringify(answer)} + '，'));
          if (!w) return null;
          const l = w.getAttribute('aria-label');
          w.click();
          return l;
        })()`);
        await sleep(230);
        const msg = await mainText();
        check(
          Boolean(wrongLabel) && (msg.includes('再想想') || msg.includes('再听一遍')),
          `${id} 第 1 题选错的反馈（听到「${heard}」）`,
        );
        check((await winTitle()) === '', `${id} 选错不会跳过题目，可以重选`);
      }
      if (id === 'opp-04' && r === 0) await shot('shots/new-opposite-4options.png');
      if (id === 'opp-07' && r === 0) await shot('shots/new-opposite-opposite.png');

      const clicked = await ev(`(() => {
        const b = ${OPTION_BTNS}.find((b) => (b.getAttribute('aria-label') || '').startsWith(${JSON.stringify(answer)} + '，'));
        if (!b) return false;
        b.click();
        return true;
      })()`);
      if (!clicked) {
        check(false, `${id} 第 ${r + 1} 题找不到正确选项「${answer}」`);
        break;
      }
      await sleep(1300);
    }
    await sleep(400);
    const title = await winTitle();
    check(title === '口令全部完成！', `${id}（${cfg.mode === 'same' ? '正口令' : '反口令'} ${cfg.rounds} 题）通关：${title}`);
    check(voiceHits === cfg.rounds, `${id} 每题「听口令」都播出对应的预生成音频（${voiceHits}/${cfg.rounds}）`);
  }

  // 降级：预生成音频播不出来（文件缺失/被拦）时退回浏览器朗读，不卡住游戏
  await goto('g/opposite/play/opp-01');
  await ev(`(() => {
    window.__tts = [];
    HTMLMediaElement.prototype.play = function () { return Promise.reject(new Error('blocked')); };
    try { window.speechSynthesis.speak = function (u) { window.__tts.push(u.text); }; } catch (e) {}
    return true;
  })()`);
  await clickByText('听口令', true);
  await sleep(350);
  const ttsText = await ev(`window.__tts[0] || ''`);
  const askShown = await ev(`Boolean([...document.querySelectorAll('main button')].find((b) => (b.getAttribute('aria-label') || '').startsWith('再听一次口令：')))`);
  check(
    ['起立', '蹲下', '举起手', '放下手'].includes(ttsText) && askShown,
    `音频播放失败时自动退回浏览器朗读（读到「${ttsText}」），题目照常进行`,
  );
}

/* ───────────────────────────── 悄悄话传声筒 ───────────────────────────── */
const WHISPER = {
  'whisper-01': { len: 3, rounds: 2 },
  'whisper-02': { len: 3, rounds: 3 },
  'whisper-03': { len: 4, rounds: 3 },
  'whisper-04': { len: 4, rounds: 3 },
  'whisper-05': { len: 5, rounds: 3 },
  'whisper-06': { len: 5, rounds: 3 },
  'whisper-07': { len: 6, rounds: 2 },
  'whisper-08': { len: 6, rounds: 3 },
};

async function verifyWhisper() {
  console.log('\n== 悄悄话传声筒 ==');
  await goto('g/whisper');
  const count = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
  check(count === 8, `关卡列表 ${count} 关`);
  const details = await ev(`[...document.querySelectorAll('button[aria-label^="第"]')].map((b) => b.innerText.replace(/\\n/g, ' '))`);
  console.log('   关卡：', details.slice(0, 2).join(' ｜ '), '…');

  for (const [id, cfg] of Object.entries(WHISPER)) {
    await goto(`g/whisper/play/${id}`);
    if (id === 'whisper-03') await shot('shots/new-whisper-start.png');
    let broken = false;
    for (let r = 0; r < cfg.rounds && !broken; r++) {
      const started = await clickByText('开始听悄悄话');
      if (!started) {
        broken = true;
        break;
      }
      // 像小朋友一样盯着看：一起看时把整排读下来，一个传一个时逐个记
      let seq = null;
      const seen = [];
      let lastSeen = '';
      let palette = [];
      let tookOneByOneShot = false;
      for (let t = 0; t < 500; t++) {
        const st = await ev(`(() => {
          const main = document.querySelector('main');
          const palette = [...main.querySelectorAll('button')]
            .filter((b) => (b.getAttribute('aria-label') || '').startsWith('图案 '))
            .map((b) => b.getAttribute('aria-label').replace('，已选', ''));
          const big = [...main.querySelectorAll('span.emoji.h-32')].map((e) => e.textContent.trim());
          const cards = [...main.querySelectorAll('span.emoji')].map((e) => e.textContent.trim());
          return { palette, big, cards, text: main.innerText };
        })()`);
        if (st.palette.length > 0) {
          palette = st.palette;
          break;
        }
        if (st.text.includes('记住它们') && !seq) seq = st.cards.filter(Boolean);
        if (st.big.length === 1) {
          const e = st.big[0];
          if (e && e !== lastSeen) {
            seen.push(e);
            lastSeen = e;
          }
          if (id === 'whisper-02' && r === 0 && seen.length === 2 && !tookOneByOneShot) {
            tookOneByOneShot = true;
            await shot('shots/new-whisper-onebyone.png');
          }
        }
        if (id === 'whisper-03' && r === 0 && t === 8 && st.text.includes('记住它们')) {
          await shot('shots/new-whisper-together.png');
        }
        await sleep(90);
      }
      if (!seq) seq = seen.slice();
      if (!seq || seq.length !== cfg.len) {
        check(false, `${id} 第 ${r + 1} 句：记住的图案数 ${seq ? seq.length : 0}，期望 ${cfg.len}`);
        broken = true;
        break;
      }
      if (palette.length < cfg.len) {
        check(false, `${id} 第 ${r + 1} 句：选项不足`);
        broken = true;
        break;
      }
      if (id === 'whisper-03' && r === 0) await shot('shots/new-whisper-recall.png');

      // 故意点错一次（whisper-01 第 1 句）：点一个不是第一个的图案
      if (id === 'whisper-01' && r === 0) {
        const wrongEmoji = palette.map((p) => p.replace('图案 ', '')).find((e) => e !== seq[0]);
        const clickedWrong = await ev(`(() => {
          const b = [...document.querySelectorAll('main button')].find((b) => {
            const l = (b.getAttribute('aria-label') || '').replace('，已选', '');
            return l === ${JSON.stringify('图案 ' + wrongEmoji)};
          });
          if (!b) return false;
          b.click();
          return true;
        })()`);
        await sleep(180);
        const m = await mainText();
        check(clickedWrong && m.includes('顺序不对'), '点错顺序有温和提示，不会直接给答案');
      }

      for (const e of seq) {
        const want = `图案 ${e}`;
        const ok = await ev(`(() => {
          const b = [...document.querySelectorAll('main button')].find((b) => {
            const l = (b.getAttribute('aria-label') || '').replace('，已选', '');
            return l === ${JSON.stringify(want)};
          });
          if (!b || b.disabled) return false;
          b.click();
          return true;
        })()`);
        if (!ok) {
          check(false, `${id} 第 ${r + 1} 句：点不到图案 ${e}`);
          broken = true;
          break;
        }
        await sleep(80);
      }
      if (broken) break;
      await sleep(1300);
    }
    await sleep(300);
    const title = await winTitle();
    check(!broken && title === '悄悄话一字不差传到啦！', `${id} 通关：${title}`);
    if (id === 'whisper-01') await shot('shots/new-whisper-win.png');
  }
}

/* ───────────────────────────── 故事接龙 ───────────────────────────── */
const STORY = {
  'story-01': ['🥚', '🍳', '😋'],
  'story-02': ['🥚', '🐣', '🦆'],
  'story-03': ['🥚', '🐣', '🐤', '🐔'],
  'story-04': ['🌱', '🌳', '🌸', '🍎'],
  'story-05': ['🌱', '🥕', '🐰', '😋'],
  'story-06': ['❄️', '⛄', '☀️', '💧'],
  'story-07': ['🌅', '☀️', '🌇', '🌙'],
  'story-08': ['☀️', '⛅', '☁️', '🌧️', '🌈'],
  'story-09': ['🌱', '🌸', '🍎', '🍂', '❄️'],
};

const stripVS = (s) => s.replace(/\uFE0F/g, '');

async function storyPlace(emoji) {
  const needle = stripVS(`图卡 ${emoji}，点一下放进下一个空格`);
  return ev(`(() => {
    const b = [...document.querySelectorAll('main button')].find((b) => {
      const l = (b.getAttribute('aria-label') || '').replace(/\\uFE0F/g, '');
      return l === ${JSON.stringify(needle)};
    });
    if (!b || b.disabled) return false;
    b.click();
    return true;
  })()`);
}

async function verifyStory() {
  console.log('\n== 故事接龙 ==');
  // 预生成故事朗读音频：9 关各一条都要能被访问到（scripts/gen-voice.mjs --set=story 的产物）
  const missingAudio = [];
  for (const id of Object.keys(STORY)) {
    const res = await fetch(`${APP}/audio/story/${id}.wav`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!res.ok || !(res.headers.get('content-type') || '').includes('audio') || buf.length < 8000) missingAudio.push(id);
  }
  check(
    missingAudio.length === 0,
    `9 条预生成故事朗读音频可访问（${missingAudio.length ? `缺 ${missingAudio.join('、')}` : 'story-01 … story-09'}）`,
  );
  await goto('g/story');
  const count = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
  check(count === 9, `关卡列表 ${count} 关`);
  const details = await ev(`[...document.querySelectorAll('button[aria-label^="第"]')].map((b) => b.innerText.replace(/\\n/g, ' '))`);
  console.log('   关卡：', details.slice(0, 3).join(' ｜ '), '…');

  for (const [id, order] of Object.entries(STORY)) {
    await goto(`g/story/play/${id}`);
    if (id === 'story-01') await installVoiceSpy();
    const slots = await ev(`[...document.querySelectorAll('main button')].filter((b) => (b.getAttribute('aria-label') || '').startsWith('第 ')).length`);
    const cards = await ev(`[...document.querySelectorAll('main button')].filter((b) => (b.getAttribute('aria-label') || '').startsWith('图卡 ')).length`);
    check(slots === order.length && cards === order.length, `${id}：${order.length} 个格子 + ${order.length} 张图卡`);
    if (id === 'story-03') await shot('shots/new-story-start.png');
    if (id === 'story-08') await shot('shots/new-story-5cards.png');

    if (id === 'story-01') {
      // 故意排错：先放第二张，再放第一张
      await storyPlace(order[1]);
      await sleep(90);
      await storyPlace(order[0]);
      await sleep(90);
      await storyPlace(order[2]);
      await sleep(560);
      const m = await mainText();
      check(m.includes('放反'), '顺序放反时给出提示，并标出红色的卡片');
      await sleep(850);
      const back = await ev(`[...document.querySelectorAll('main button')].filter((b) => (b.getAttribute('aria-label') || '').startsWith('图卡 ')).length`);
      check(back === 2, `放反的 2 张卡退回等待区（剩 ${back} 张），放对的那张留在原位`);
      const a = await storyPlace(order[0]);
      await sleep(90);
      const b = await storyPlace(order[1]);
      await sleep(720);
      check(a && b, '把正确的两张补上去');
    } else {
      for (const e of order) {
        const ok = await storyPlace(e);
        if (!ok) {
          check(false, `${id} 放不下图卡 ${e}`);
          break;
        }
        await sleep(85);
      }
      await sleep(720);
    }
    const title = await winTitle();
    check(title === '故事排好啦！', `${id} 通关：${title}`);
    if (id === 'story-01') {
      await shot('shots/new-story-win.png');
      const hasReadBtn = await ev(`Boolean(document.querySelector('button[aria-label^="听一听故事："]'))`);
      check(hasReadBtn, '通关后故事句子下有「听一听」按钮');
      // 通关时已自动读一遍；再用真实点击「听一听」确认播的是预生成故事音频
      await realClickAria('听一听故事：');
      await sleep(320);
      const played = (await ev(`window.__playedVoice || []`)) || [];
      check(
        played[played.length - 1] === '/audio/story/story-01.wav',
        `点「听一听」播出预生成故事音频（${played[played.length - 1] || '无'}）`,
      );
      // 降级：故事音频播不出来时退回浏览器朗读，不妨碍看字 / 讲给大人
      await ev(`(() => {
        window.__tts = [];
        HTMLMediaElement.prototype.play = function () { return Promise.reject(new Error('blocked')); };
        try { window.speechSynthesis.speak = function (u) { window.__tts.push(u.text); }; } catch (e) {}
        return true;
      })()`);
      await realClickAria('听一听故事：');
      await sleep(280);
      const tts = (await ev(`window.__tts || []`)) || [];
      check(
        tts.some((t) => t.includes('煎蛋')),
        `故事音频播不出时退回浏览器朗读（${(tts[0] || '无').slice(0, 16)}…）`,
      );
    }
  }
}

/* ───────────────────────────── 图形抱团 ───────────────────────────── */
const HUDDLE = {
  'hug-01': [{ count: 6, size: 2 }, { count: 6, size: 2 }],
  'hug-02': [{ count: 6, size: 3 }, { count: 6, size: 2 }],
  'hug-03': [{ count: 8, size: 2 }, { count: 6, size: 3 }],
  'hug-04': [{ count: 9, size: 3 }, { count: 8, size: 4 }],
  'hug-05': [{ count: 10, size: 2 }, { count: 9, size: 3 }],
  'hug-06': [{ count: 12, size: 4 }, { count: 10, size: 5 }],
  'hug-07': [{ count: 12, size: 3 }, { count: 12, size: 4 }],
  'hug-08': [{ count: 12, size: 2 }, { count: 12, size: 3 }, { count: 12, size: 4 }],
};

const hugClickChar = () =>
  ev(`(() => {
    const b = [...document.querySelectorAll('main button')].find((b) => {
      const l = b.getAttribute('aria-label') || '';
      return l.startsWith('图形宝宝') && !l.includes('选中');
    });
    if (!b) return false;
    b.click();
    return true;
  })()`);

const hugCounts = () =>
  ev(`(() => ({
    pool: [...document.querySelectorAll('main button')].filter((b) => (b.getAttribute('aria-label') || '').startsWith('图形宝宝')).length,
    selected: [...document.querySelectorAll('main button')].filter((b) => (b.getAttribute('aria-label') || '').includes('选中')).length,
    groups: [...document.querySelectorAll('main span')].filter((s) => s.textContent.includes('团 ·')).length,
  }))()`);

async function verifyHuddle() {
  console.log('\n== 图形抱团 ==');
  // 预生成口令音频：2 / 3 / 4 / 5 个抱一团共 4 条都要能被访问到（scripts/gen-voice.mjs --set=huddle 的产物）
  const missingAudio = [];
  for (const size of [2, 3, 4, 5]) {
    const res = await fetch(`${APP}/audio/huddle/size-${size}.wav`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!res.ok || !(res.headers.get('content-type') || '').includes('audio') || buf.length < 8000) missingAudio.push(`size-${size}`);
  }
  check(
    missingAudio.length === 0,
    `4 条预生成抱团口令音频可访问（${missingAudio.length ? `缺 ${missingAudio.join('、')}` : 'size-2 … size-5'}）`,
  );
  await goto('g/huddle');
  const count = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
  check(count === 8, `关卡列表 ${count} 关`);
  const details = await ev(`[...document.querySelectorAll('button[aria-label^="第"]')].map((b) => b.innerText.replace(/\\n/g, ' '))`);
  console.log('   关卡：', details.slice(0, 2).join(' ｜ '), '…');

  for (const [id, rounds] of Object.entries(HUDDLE)) {
    await goto(`g/huddle/play/${id}`);
    if (id === 'hug-01') await shot('shots/new-huddle-start.png');
    if (id === 'hug-01') {
      await installVoiceSpy();
      check(
        await ev(`Boolean(document.querySelector('button[aria-label^="听口令："]'))`),
        '口令旁边有「听口令」按钮',
      );
      await realClickAria('听口令：');
      await sleep(300);
      const played = (await ev(`window.__playedVoice || []`)) || [];
      check(
        played[played.length - 1] === '/audio/huddle/size-2.wav',
        `点「听口令」播出预生成口令音频（${played[played.length - 1] || '无'}）`,
      );
      // 降级：口令音频播不出来时退回浏览器朗读
      await ev(`(() => {
        window.__tts = [];
        HTMLMediaElement.prototype.play = function () { return Promise.reject(new Error('blocked')); };
        try { window.speechSynthesis.speak = function (u) { window.__tts.push(u.text); }; } catch (e) {}
        return true;
      })()`);
      await realClickAria('听口令：');
      await sleep(260);
      const tts = (await ev(`window.__tts || []`)) || [];
      check(
        tts.some((t) => t.includes('2 个抱一团')),
        `口令音频播不出时退回浏览器朗读（${(tts[0] || '无').slice(0, 14)}…）`,
      );
    }
    let ok = true;
    for (let r = 0; r < rounds.length && ok; r++) {
      const { count: total, size } = rounds[r];
      const txt = await mainText();
      if (!txt.includes(`${size} 个抱一团！`)) {
        check(false, `${id} 第 ${r + 1} 轮口令应为「${size} 个抱一团」`);
        ok = false;
        break;
      }
      const start = await hugCounts();
      if (start.pool !== total) {
        check(false, `${id} 第 ${r + 1} 轮图形宝宝数 ${start.pool} ≠ ${total}`);
        ok = false;
        break;
      }
      const groups = total / size;
      for (let g = 0; g < groups && ok; g++) {
        if (id === 'hug-01' && r === 0 && g === 0) {
          // 少选一个就按「抱一团」：应该提示还差 1 个，不出团
          await hugClickChar();
          await sleep(70);
          await clickByText('抱一团！');
          await sleep(220);
          const m = await mainText();
          check(m.includes('还差 1 个'), '数量不对时提示「还差 1 个」，不会直接抱团');
          check((await hugCounts()).groups === 0, '数量不对时不会生成团');
          await hugClickChar();
          await sleep(70);
        } else {
          for (let k = 0; k < size; k++) {
            const c = await hugClickChar();
            if (!c) {
              ok = false;
              break;
            }
            await sleep(55);
          }
        }
        if (!ok) break;
        if (id === 'hug-06' && r === 1 && g === 0) await shot('shots/new-huddle-mid.png');
        await clickByText('抱一团！');
        await sleep(140);
        const now = await hugCounts();
        if (now.pool !== total - size * (g + 1) || now.selected !== 0) {
          check(false, `${id} 第 ${r + 1} 轮第 ${g + 1} 团后宝宝数 ${now.pool}，期望 ${total - size * (g + 1)}`);
          ok = false;
          break;
        }
      }
      if (!ok) break;
      if (r < rounds.length - 1) await sleep(1200);
    }
    await sleep(600);
    const title = await winTitle();
    check(ok && title === '全部抱成一团啦！', `${id}（${rounds.map((x) => `${x.count} 个，${x.size} 个一抱`).join(' → ')}）通关：${title}`);
    if (id === 'hug-01') await shot('shots/new-huddle-win.png');
  }
}

/* ───────────────────────────── 我的游戏（想玩 / 不想玩 / 归档） ───────────────────────────── */
const tabInfo = () =>
  ev(`[...document.querySelectorAll('[role="tab"]')].map((b) => ({
    key: b.dataset.tab,
    label: b.getAttribute('aria-label') || '',
    selected: b.getAttribute('aria-selected') === 'true',
  }))`);
const tabLabel = (tabs, key) => tabs.find((t) => t.key === key)?.label ?? '';
const clickTab = (key) =>
  ev(`(() => {
    const b = document.querySelector('[role="tab"][data-tab="${key}"]');
    if (!b) return false;
    b.click();
    return true;
  })()`);
const cardTitles = () => ev(`[...document.querySelectorAll('article h2')].map((h) => h.textContent)`);
const hasAria = (label) =>
  ev(`Boolean([...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(label)}))`);
const clickAria = (label) =>
  ev(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(label)});
    if (!b) return false;
    b.click();
    return true;
  })()`);
const hasBadge = (text) =>
  ev(`[...document.querySelectorAll('article span')].some((s) => s.textContent.trim() === ${JSON.stringify(text)})`);
const shelfMap = () =>
  ev(`(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('arcade.v1') || '{}');
      return (raw.state || {}).library || {};
    } catch (e) {
      return {};
    }
  })()`);

async function verifyLibrary() {
  console.log('\n== 我的游戏 ==');
  await goto('');
  await ev(`localStorage.clear()`);
  await goto('');

  // 初始：4 个分类标签，默认停在「全部」，8 张卡片
  let tabs = await tabInfo();
  check(
    tabs.length === 4 && tabs.map((t) => t.key).join(',') === 'mine,all,skip,archive',
    `大厅 4 个分类标签：${tabs.map((t) => t.label).join(' ｜ ')}`,
  );
  check(tabs.find((t) => t.key === 'all')?.selected === true, '没有我的游戏时默认停在「全部」');
  check((await cardTitles()).length === 14, '未标记时「全部」显示 14 张卡片');

  // 加入 / 移出「我的游戏」
  check(await clickAria('把七巧板加入我的游戏'), '卡片上有「加入我的游戏」按钮');
  tabs = await tabInfo();
  check(tabLabel(tabs, 'mine') === '我的游戏，1 款', '加入后「我的游戏」计数变 1 款');
  check((await shelfMap()).tangram === 'want', 'library.tangram = want 已写入 localStorage');
  check(await hasBadge('想玩'), '卡片显示「想玩」徽标');
  check(await hasAria('把七巧板移出我的游戏'), '已加入时按钮变为「已在我的游戏」（可移出）');
  check(await clickAria('把七巧板移出我的游戏'), '点击「已在我的游戏」可移出');
  check(!('tangram' in (await shelfMap())), '移出后 localStorage 里不再有 tangram');

  // 加两款，切到「我的游戏」标签
  await clickAria('把七巧板加入我的游戏');
  await clickAria('把翻翻乐加入我的游戏');
  await sleep(120);
  await clickTab('mine');
  await sleep(150);
  check(
    (await cardTitles()).join(',') === '七巧板,翻翻乐',
    '「我的游戏」只显示已加入的 2 款，保持大厅顺序',
  );

  // 不想玩：从「我的游戏」移到「不想玩」
  check(await clickAria('把翻翻乐标记为不想玩'), '「我的游戏」卡片上有「不想玩」');
  tabs = await tabInfo();
  check(
    tabLabel(tabs, 'mine') === '我的游戏，1 款' && tabLabel(tabs, 'skip') === '不想玩，1 款',
    '「不想玩」计数变 1 款，「我的游戏」回到 1 款',
  );
  check((await cardTitles()).join(',') === '七巧板', '标记后翻翻乐从「我的游戏」移走');
  check((await shelfMap()).memory === 'skip', 'library.memory = skip');
  await clickTab('skip');
  await sleep(150);
  check((await cardTitles()).join(',') === '翻翻乐', '「不想玩」标签下显示翻翻乐');
  check((await hasBadge('不想玩')) && (await hasAria('把翻翻乐加入我的游戏')), '「不想玩」卡片带徽标并提供「加入我的游戏」');

  // 取消标记（回到未分类）
  check(await clickAria('取消翻翻乐的不想玩标记'), '「不想玩」卡片有「取消标记」');
  check(!('memory' in (await shelfMap())), '取消标记后 library 里不再有 memory');
  const skipEmpty = await bodyText();
  check(skipEmpty.includes('没有不想玩的游戏'), '「不想玩」为空时显示引导文案');

  // 从「不想玩」里加回来
  await clickTab('all');
  await sleep(120);
  await clickAria('把翻翻乐标记为不想玩');
  await clickTab('skip');
  await sleep(150);
  check(await clickAria('把翻翻乐加入我的游戏'), '「不想玩」里的游戏可以重新「加入我的游戏」');
  tabs = await tabInfo();
  check(
    tabLabel(tabs, 'mine') === '我的游戏，2 款' && tabLabel(tabs, 'skip') === '不想玩，0 款',
    '重新加入后计数正确（我的游戏 2 款 / 不想玩 0 款）',
  );
  check((await shelfMap()).memory === 'want', 'library.memory 回到 want');

  // 归档门槛：没通关不给归档
  await clickTab('mine');
  await sleep(150);
  check(!(await hasAria('把七巧板归档')), '未通关的游戏没有「归档」按钮');
  const mineTxt = await bodyText();
  check(mineTxt.includes('全部通关后可归档'), '未通关时卡片提示「全部通关后可归档」');
  await shot('shots/new-library-mine.png');

  // 通关后归档：把图形抱团加入并写入全部 8 关通关记录，刷新验证持久化
  await clickTab('all');
  await sleep(120);
  await clickAria('把图形抱团加入我的游戏');
  await ev(`(() => {
    const raw = JSON.parse(localStorage.getItem('arcade.v1'));
    const state = raw.state || raw;
    state.progress = state.progress || {};
    state.progress.huddle = {};
    for (const id of ['hug-01','hug-02','hug-03','hug-04','hug-05','hug-06','hug-07','hug-08']) {
      state.progress.huddle[id] = { stars: 3, bestMs: 12000, bestSteps: 4, clearedAt: Date.now() };
    }
    localStorage.setItem('arcade.v1', JSON.stringify(raw));
    return true;
  })()`);
  await goto('');
  tabs = await tabInfo();
  check(tabs.find((t) => t.key === 'mine')?.selected === true, '刷新后有想玩的游戏，默认停在「我的游戏」');
  check(
    (await cardTitles()).join(',') === '七巧板,翻翻乐,图形抱团',
    '刷新后「我的游戏」恢复 3 款（分类已持久化）',
  );
  check(await hasBadge('已通关'), '全部关卡通关后卡片显示「已通关」徽标');
  check(await hasAria('把图形抱团归档'), '全部通关后出现「归档」按钮');

  // 归档 → 进「已归档」；取消归档 → 回「我的游戏」
  check(await clickAria('把图形抱团归档'), '点击「归档」');
  tabs = await tabInfo();
  check(
    tabLabel(tabs, 'mine') === '我的游戏，2 款' && tabLabel(tabs, 'archive') === '已归档，1 款',
    '归档后计数：我的游戏 2 款 / 已归档 1 款',
  );
  check((await cardTitles()).join(',') === '七巧板,翻翻乐', '归档后图形抱团从「我的游戏」移走');
  check((await shelfMap()).huddle === 'archive', 'library.huddle = archive');
  await clickTab('archive');
  await sleep(150);
  check((await cardTitles()).join(',') === '图形抱团', '「已归档」标签下显示图形抱团');
  check((await hasBadge('已归档')) && (await hasBadge('已通关')), '归档卡片带「已归档」「已通关」徽标');
  check(await hasAria('取消图形抱团的归档'), '已归档卡片有「取消归档」按钮');
  check(!(await hasAria('把图形抱团归档')), '已归档后不再出现「归档」按钮');
  await shot('shots/new-library-archive.png');
  check(await clickAria('取消图形抱团的归档'), '点击「取消归档」');
  tabs = await tabInfo();
  check(
    tabLabel(tabs, 'mine') === '我的游戏，3 款' && tabLabel(tabs, 'archive') === '已归档，0 款',
    '取消归档后回到「我的游戏」（3 款），已归档清零',
  );
  check((await shelfMap()).huddle === 'want', 'library.huddle 回到 want');

  // 「全部」仍列出 14 款，并带状态徽标；空归档标签有引导
  await clickTab('all');
  await sleep(150);
  check((await cardTitles()).length === 14, '「全部」标签仍列出 14 款游戏');
  check(await hasBadge('想玩'), '「全部」里的卡片带「想玩」徽标');
  await clickTab('archive');
  await sleep(150);
  check((await bodyText()).includes('还没有归档的游戏'), '「已归档」为空时显示引导文案');

  // 关卡列表页的快捷开关
  await goto('g/story');
  check(await hasAria('把故事接龙加入我的游戏'), '关卡列表页有「加入我的游戏」开关');
  check(await clickAria('把故事接龙加入我的游戏'), '关卡列表页点「加入我的游戏」');
  await sleep(150);
  await shot('shots/new-library-levels.png');
  check((await shelfMap()).story === 'want', '关卡列表页加入后 library.story = want');
  const lvlBtn = await ev(`(() => {
    const b = [...document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === '把故事接龙移出我的游戏');
    return b ? b.textContent.trim() : '';
  })()`);
  check(lvlBtn === '已在我的游戏', `关卡列表页按钮变为「${lvlBtn || '（未找到）'}」`);
  await clickAria('把故事接龙移出我的游戏');
  check(!('story' in (await shelfMap())), '关卡列表页再点一下移出');

  // 收尾：清空本机存档，避免影响后续用例
  await ev(`localStorage.clear()`);
  await goto('');
}

/* ───────────────────────────── 第三批：规律小火车 ───────────────────────────── */
const PATTERN_ROUNDS = {
  'pat-01': 3,
  'pat-02': 3,
  'pat-03': 4,
  'pat-04': 4,
  'pat-05': 4,
  'pat-06': 4,
  'pat-07': 3,
  'pat-08': 4,
};

/** 由车厢内容反推「下一节该选哪一个」：数量递增看个数，循环规律找最小重复周期 */
function patternAnswer(cars) {
  const chars = cars.map((c) => [...c]);
  const lens = chars.map((a) => a.length);
  const maxLen = Math.max(...lens);
  if (maxLen > 1 && lens[lens.length - 1] === maxLen) {
    return `选 ${lens[lens.length - 1] + 1} 个 ${chars[chars.length - 1][0]} 当下一节车厢`;
  }
  const seq = chars.map((a) => a[0]);
  let p = 1;
  for (; p <= seq.length; p++) {
    let ok = true;
    for (let i = 0; i < seq.length; i++) {
      if (seq[i] !== seq[i % p]) {
        ok = false;
        break;
      }
    }
    if (ok) break;
  }
  return `选 ${seq[seq.length % p]} 当下一节车厢`;
}

async function verifyPattern() {
  console.log('\n== 规律小火车 ==');
  await goto('g/pattern');
  const count = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
  check(count === 8, `关卡列表 ${count} 关`);
  let wrongDone = false;
  for (const [id, n] of Object.entries(PATTERN_ROUNDS)) {
    await goto(`g/pattern/play/${id}`);
    if (id === 'pat-01') await shot('shots/new-pattern-start.png');
    if (id === 'pat-07') await shot('shots/new-pattern-count.png');
    let solved = 0;
    for (let r = 0; r < n; r++) {
      const cars = await ev(
        `[...document.querySelectorAll('[aria-label="小火车车厢"] > [role="listitem"]')].filter((el) => (el.getAttribute('aria-label') || '').startsWith('第 ')).map((el) => el.textContent.trim())`,
      );
      if (cars.length === 0) break;
      const target = patternAnswer(cars);
      if (!wrongDone) {
        const wrong = await ev(`(() => {
          const b = [...document.querySelectorAll('main button')].find((x) => {
            const l = x.getAttribute('aria-label') || '';
            return l.startsWith('选 ') && l !== ${JSON.stringify(target)};
          });
          if (!b) return null;
          b.click();
          return b.getAttribute('aria-label');
        })()`);
        await sleep(220);
        check(Boolean(wrong) && (await mainText()).includes('再看看'), `规律选错给提示（选了 ${wrong}）`);
        wrongDone = true;
        await sleep(340);
      }
      const ok = await ev(`(() => {
        const b = [...document.querySelectorAll('main button')].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(target)});
        if (!b) return false;
        b.click();
        return true;
      })()`);
      if (!ok) break;
      solved += 1;
      await sleep(1120);
    }
    check(solved === n, `${id} 完成 ${solved}/${n} 题`);
    await sleep(260);
    const title = await winTitle();
    check(title === '小火车出发啦！', `${id} 通关：${title}`);
  }
}

/* ───────────────────────────── 第三批：小机器人回家 ───────────────────────────── */
const PATH_SOL = {
  'path-01': ['right', 'right'],
  'path-02': ['right', 'right', 'down', 'down'],
  'path-03': ['right', 'down', 'down', 'down', 'left'],
  'path-04': ['down', 'right', 'right', 'right', 'up'],
  'path-05': ['right', 'down', 'down', 'down', 'down', 'right', 'right', 'right', 'up', 'up', 'up', 'up'],
  'path-06': ['down', 'down', 'down', 'right', 'right', 'up', 'up', 'right', 'right', 'down', 'down', 'down'],
  'path-07': ['right', 'down', 'down', 'right', 'right', 'right', 'up', 'up'],
  'path-08': ['down', 'down', 'down', 'right', 'right', 'up', 'up', 'right', 'right', 'up'],
};
const PATH_DIR_LABEL = { up: '向上', down: '向下', left: '向左', right: '向右' };
const clickGo = () =>
  ev(`(() => {
    const b = [...document.querySelectorAll('main button')].find((x) => x.textContent.trim() === '出发！');
    if (!b) return false;
    b.click();
    return true;
  })()`);

async function verifyPath() {
  console.log('\n== 小机器人回家 ==');
  await goto('g/path');
  const count = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
  check(count === 8, `关卡列表 ${count} 关`);
  for (const [id, sol] of Object.entries(PATH_SOL)) {
    await goto(`g/path/play/${id}`);
    if (id === 'path-01') {
      await clickGo();
      await sleep(220);
      check((await mainText()).includes('先点方向按钮'), '没有指令就点「出发」会温和提示');
      await clickAria('加一步：向左');
      await sleep(80);
      await clickGo();
      await sleep(700);
      check((await mainText()).includes('撞到墙'), '指令撞墙时提示「撞到墙」并停在原地');
      const pos = await ev(`document.querySelector('[aria-label^="机器人，"]')?.getAttribute('aria-label') || ''`);
      check(pos === '机器人，第 2 行第 1 列', `撞墙后机器人停在起点：${pos}`);
      await clickAria('退一步（撤回最后一步）');
      await sleep(140);
      const chips0 = await ev(`document.querySelectorAll('ol[aria-label="方向指令"] li').length`);
      check(chips0 === 0, '「退一步」撤回了撞墙的那一步');
    }
    for (const d of sol) {
      const ok = await clickAria(`加一步：${PATH_DIR_LABEL[d]}`);
      if (!ok) break;
      await sleep(25);
    }
    if (id === 'path-05') await shot('shots/new-path.png');
    const chips = await ev(`document.querySelectorAll('ol[aria-label="方向指令"] li').length`);
    check(chips === sol.length, `${id} 指令条排了 ${chips} 步（解 ${sol.length} 步）`);
    await clickGo();
    for (let t = 0; t < 48; t++) {
      if (await ev(`!!document.querySelector('#win-title')`)) break;
      await sleep(250);
    }
    const title = await winTitle();
    check(title === '机器人回家啦！', `${id} 通关：${title}`);
  }
}

/* ───────────────────────────── 第三批：数字天平 ───────────────────────────── */
const BAL_ROUNDS = {
  'bal-01': 3,
  'bal-02': 4,
  'bal-03': 4,
  'bal-04': 3,
  'bal-05': 4,
  'bal-06': 4,
  'bal-07': 4,
  'bal-08': 4,
};
const readPans = () =>
  ev(`(() => {
    const get = (prefix) => {
      const el = [...document.querySelectorAll('[role="group"]')].find((e) => (e.getAttribute('aria-label') || '').startsWith(prefix));
      if (!el) return -1;
      const m = el.getAttribute('aria-label').match(/(\\d+)/);
      return m ? Number(m[1]) : -1;
    };
    return {
      left: get('左边盘子'),
      right: get('右边盘子'),
      compare: Boolean(document.querySelector('button[aria-label="左边多"]')),
    };
  })()`);

async function verifyBalance() {
  console.log('\n== 数字天平 ==');
  await goto('g/balance');
  const count = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
  check(count === 8, `关卡列表 ${count} 关`);
  let wrongDone = false;
  for (const [id, n] of Object.entries(BAL_ROUNDS)) {
    await goto(`g/balance/play/${id}`);
    if (id === 'bal-01') await shot('shots/new-balance.png');
    if (id === 'bal-04') await shot('shots/new-balance-equalize.png');
    let solved = 0;
    for (let r = 0; r < n; r++) {
      let st = await readPans();
      if (st.left < 0) break;
      if (st.compare) {
        const truth = st.left > st.right ? '左边多' : st.right > st.left ? '右边多' : '一样多';
        if (!wrongDone) {
          const wrong = truth === '左边多' ? '右边多' : '左边多';
          await clickAria(wrong);
          await sleep(220);
          check((await mainText()).includes('再数一数'), `比多少选错给提示（选了「${wrong}」）`);
          wrongDone = true;
          await sleep(360);
        }
        const ok = await clickAria(truth);
        if (ok) solved += 1;
        await sleep(1200);
      } else {
        if (id === 'bal-04' && r === 0) {
          const before = st.left;
          await clickAria('左边减一个');
          await sleep(180);
          const mid = await readPans();
          check(mid.left === before - 1, `点「左边减一个」：左边 ${before} → ${mid.left} 个`);
          await clickAria('左边加一个');
          await sleep(180);
          const back = await readPans();
          check(back.left === before, `点「左边加一个」：左边回到 ${back.left} 个`);
        }
        for (let g = 0; g < 30; g++) {
          st = await readPans();
          if (st.left < 0 || st.compare || st.left === st.right) break;
          const side = st.left < st.right ? '左' : '右';
          await clickAria(`${side}边加一个`);
          await sleep(170);
        }
        solved += 1;
        await sleep(1220);
      }
    }
    check(solved === n, `${id} 完成 ${solved}/${n} 题`);
    await sleep(260);
    const title = await winTitle();
    check(title === '天平平衡啦！', `${id} 通关：${title}`);
  }
}

/* ───────────────────────────── 第三批：补缺小工匠 ───────────────────────────── */
async function verifyPatch() {
  console.log('\n== 补缺小工匠 ==');
  await goto('g/patch');
  const count = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
  check(count === 8, `关卡列表 ${count} 关`);
  let wrongDone = false;
  for (let li = 1; li <= 8; li++) {
    const id = `patch-0${li}`;
    const isHalf = li <= 4;
    const n = 3;
    await goto(`g/patch/play/${id}`);
    if (id === 'patch-01') await shot('shots/new-patch-half.png');
    if (id === 'patch-07') await shot('shots/new-patch-brick.png');
    let solved = 0;
    for (let r = 0; r < n; r++) {
      if (isHalf) {
        const leftLabel = await ev(
          `document.querySelector('[role="img"][aria-label^="左半边："]')?.getAttribute('aria-label').replace('左半边：', '') || ''`,
        );
        const target = `选右边这一半：${leftLabel}`;
        if (!wrongDone) {
          const wrong = await ev(`(() => {
            const b = [...document.querySelectorAll('main button')].find((x) => {
              const l = x.getAttribute('aria-label') || '';
              return l.startsWith('选右边这一半：') && l !== ${JSON.stringify(target)};
            });
            if (!b) return null;
            b.click();
            return b.getAttribute('aria-label');
          })()`);
          await sleep(220);
          check(Boolean(wrong) && (await mainText()).includes('再看看左边'), `对称选错给提示（选了 ${wrong}）`);
          wrongDone = true;
          await sleep(340);
        }
        const ok = await ev(`(() => {
          const b = [...document.querySelectorAll('main button')].find((x) => x.getAttribute('aria-label') === ${JSON.stringify(target)});
          if (!b) return false;
          b.click();
          return true;
        })()`);
        if (!ok) break;
        solved += 1;
        await sleep(1220);
      } else {
        const info = await ev(`(() => {
          const labels = [...document.querySelectorAll('[role="img"][aria-label]')].map((e) => e.getAttribute('aria-label'));
          const missing = labels.find((l) => l.startsWith('缺了一块砖：'));
          if (!missing) return null;
          const m = missing.match(/缺了一块砖：第 (\\d+) 行第 (\\d+) 列/);
          const row = m[1];
          const col = m[2];
          const re = /^第 (\\d+) 行第 (\\d+) 列：(.+)$/;
          let color = '';
          let motif = '';
          for (const l of labels) {
            const mm = l.match(re);
            if (!mm) continue;
            const desc = mm[3];
            if (mm[1] === row) motif = desc.slice(2).replace('砖', '');
            if (mm[2] === col) color = desc.slice(0, 2);
          }
          return { row, col, color, motif, target: '选 ' + color + motif + '砖' };
        })()`);
        if (!info) {
          check(false, `${id} 第 ${r + 1} 题找不到缺的砖`);
          break;
        }
        if (!wrongDone) {
          const wrong = await ev(`(() => {
            const b = [...document.querySelectorAll('main button')].find((x) => {
              const l = x.getAttribute('aria-label') || '';
              return l.startsWith('选 ') && l !== ${JSON.stringify(info.target)};
            });
            if (!b) return null;
            b.click();
            return b.getAttribute('aria-label');
          })()`);
          await sleep(220);
          check(Boolean(wrong) && (await mainText()).includes('再仔细看看'), `补墙选错给提示（选了 ${wrong}）`);
          wrongDone = true;
          await sleep(340);
        }
        const ok = await clickAria(info.target);
        if (!ok) break;
        solved += 1;
        await sleep(1220);
      }
    }
    check(solved === n, `${id} 完成 ${solved}/${n} 题`);
    await sleep(260);
    const title = await winTitle();
    check(title === '全部补齐啦！', `${id} 通关：${title}`);
  }
}

/* ───────────────────────────── 第三批：谁和谁一对 ───────────────────────────── */
const normE = (s) => s.replace(/\uFE0F/g, '');

const REL_PAIR_ONLY = {
  'rel-01': [
    ['🐰', '🥕'],
    ['🐔', '🥚'],
    ['🔑', '🔒'],
  ],
  'rel-02': [
    ['☔', '🌧️'],
    ['🍚', '🥢'],
    ['🧦', '👣'],
  ],
  'rel-03': [
    ['🐝', '🌸'],
    ['🐮', '🥛'],
    ['🌱', '💧'],
    ['🐦', '🌳'],
  ],
  'rel-04': [
    ['✏️', '📄'],
    ['🎨', '🖌️'],
    ['🍎', '🌳'],
    ['👓', '👀'],
  ],
  'rel-06': [
    ['🐛', '🦋'],
    ['🐘', '🥜'],
    ['🌻', '☀️'],
    ['🐼', '🎋'],
  ],
};

const REL_ODD = {
  'rel-05': ['🚗', '🥕', '🍓', '🐟'],
  'rel-07': ['🍌', '🐶', '🍓', '🐟'],
};

const REL_MIX_PAIRS = [
  ['🧦', '👣'],
  ['🐮', '🥛'],
  ['🐦', '🌳'],
];
const REL_MIX_ODD = ['🍌', '🐟', '🍓'];

const clickRelCard = (emoji) =>
  ev(`(() => {
    const want = (${JSON.stringify(emoji)}).replace(/\\uFE0F/g, '');
    const b = [...document.querySelectorAll('main button')].find((x) => {
      const l = (x.getAttribute('aria-label') || '').replace(/\\uFE0F/g, '');
      return l.startsWith('图卡 ' + want);
    });
    if (!b) return false;
    b.click();
    return true;
  })()`);

const relCards = () =>
  ev(`[...document.querySelectorAll('main button')].filter((b) => (b.getAttribute('aria-label') || '').startsWith('图卡 ')).map((b) => {
    const l = b.getAttribute('aria-label');
    return {
      emoji: l.replace('图卡 ', '').replace(/，.*$/, ''),
      matched: l.includes('已配对'),
      selected: l.includes('已选中'),
      disabled: b.disabled,
    };
  })`);

async function solvePair(pairs, wrongTest) {
  const partner = new Map();
  for (const [a, b] of pairs) {
    partner.set(normE(a), normE(b));
    partner.set(normE(b), normE(a));
  }
  if (wrongTest) {
    const cards = await relCards();
    const a = cards[0];
    const b = cards.find(
      (c) => normE(c.emoji) !== normE(a.emoji) && normE(c.emoji) !== partner.get(normE(a.emoji)),
    );
    await clickRelCard(a.emoji);
    await sleep(120);
    await clickRelCard(b.emoji);
    await sleep(250);
    check(
      (await mainText()).includes('好像不是一对'),
      `配错一对会提示「不是一对」并松开（${a.emoji} × ${b.emoji}）`,
    );
    await sleep(660);
  }
  for (let g = 0; g < 24; g++) {
    const cards = await relCards();
    const open = cards.filter((c) => !c.matched && !c.selected && !c.disabled);
    if (open.length === 0) break;
    const a = open[0];
    const b = open.find((c) => normE(c.emoji) === partner.get(normE(a.emoji)));
    if (!b) return false;
    await clickRelCard(a.emoji);
    await sleep(120);
    await clickRelCard(b.emoji);
    await sleep(200);
  }
  return true;
}

async function verifyRelations() {
  console.log('\n== 谁和谁一对 ==');
  await goto('g/relations');
  const count = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
  check(count === 8, `关卡列表 ${count} 关`);

  let wrongOddDone = false;
  for (const [id, pairs] of Object.entries(REL_PAIR_ONLY)) {
    await goto(`g/relations/play/${id}`);
    if (id === 'rel-01') await shot('shots/new-relations-pair.png');
    const ok = await solvePair(pairs, id === 'rel-01');
    check(ok, `${id} 配对完成（${pairs.length} 对）`);
    await sleep(1500);
    const title = await winTitle();
    check(title === '全部配对成功！', `${id} 通关：${title}`);
  }

  for (const [id, odds] of Object.entries(REL_ODD)) {
    await goto(`g/relations/play/${id}`);
    if (id === 'rel-05') await shot('shots/new-relations-odd.png');
    let solved = 0;
    for (const ans of odds) {
      if (!wrongOddDone) {
        const labels = await ev(
          `[...document.querySelectorAll('main button')].filter((b) => (b.getAttribute('aria-label') || '').startsWith('图卡 ')).map((b) => b.getAttribute('aria-label').replace('图卡 ', ''))`,
        );
        const wrongEmoji = labels.find((e) => normE(e) !== normE(ans));
        if (wrongEmoji) {
          await clickRelCard(wrongEmoji);
          await sleep(230);
          check((await mainText()).includes('再看看'), `找不同类选错给提示（选了 ${wrongEmoji}）`);
          wrongOddDone = true;
          await sleep(360);
        }
      }
      const ok = await clickRelCard(ans);
      if (ok) solved += 1;
      await sleep(1420);
    }
    check(solved === odds.length, `${id} 完成 ${solved}/${odds.length} 题`);
    await sleep(240);
    const title = await winTitle();
    check(title === '分类小达人！', `${id} 通关：${title}`);
  }

  // rel-08 混合关：先配对，再连着找 3 次不同类
  await goto('g/relations/play/rel-08');
  const okPair = await solvePair(REL_MIX_PAIRS, false);
  check(okPair, 'rel-08 第 1 题配对完成（3 对）');
  await sleep(1550);
  let solvedOdd = 0;
  for (const ans of REL_MIX_ODD) {
    const ok = await clickRelCard(ans);
    if (ok) solvedOdd += 1;
    await sleep(1450);
  }
  check(solvedOdd === REL_MIX_ODD.length, `rel-08 分类完成 ${solvedOdd}/${REL_MIX_ODD.length} 题`);
  await sleep(280);
  check((await winTitle()) === '全部完成啦！', 'rel-08 通关：全部完成啦！');
}

/* ───────────────────────────── 第三批：心情小管家 ───────────────────────────── */
const EMOTION_ROUNDS = {
  'emo-01': [{ feel: '开心' }, { feel: '难过' }, { feel: '害怕' }],
  'emo-02': [{ feel: '生气' }, { feel: '开心' }, { feel: '害怕' }],
  'emo-03': [{ feel: '生气' }, { feel: '难过' }, { feel: '害怕' }],
  'emo-04': [{ feel: '开心' }, { feel: '害怕' }, { feel: '生气' }],
  'emo-05': [
    { feel: '难过', act: '一起帮他把积木重新搭好' },
    { feel: '开心', act: '跟他说「生日快乐」' },
    { feel: '害怕', act: '陪在他身边，轻轻抱抱他' },
  ],
  'emo-06': [
    { feel: '生气', act: '先深呼吸，在心里数到五' },
    { feel: '生气', act: '深呼吸，想一想下雨天在家也能玩什么' },
    { feel: '害怕', act: '深呼吸，轻轻说「我可以试试」' },
  ],
  'emo-07': [
    { feel: '难过', act: '和他约好写信、打视频电话' },
    { feel: '害怕', act: '主动告诉老师，跟同学说对不起' },
    { feel: '开心', act: '挑一份小礼物，送上祝福' },
  ],
  'emo-08': [
    { feel: '难过', act: '先深呼吸，让自己平静下来' },
    { feel: '生气', act: '提醒他「请排队，我在你前面」' },
    { feel: '害怕', act: '先深呼吸，对自己说「我准备好了」' },
  ],
};

async function verifyEmotion() {
  console.log('\n== 心情小管家 ==');
  // 预生成情境故事音频：8 关 × 3 题 = 24 条都要能被访问到（scripts/gen-voice.mjs --set=emotion 的产物）
  const missingAudio = [];
  for (const [id, rounds] of Object.entries(EMOTION_ROUNDS)) {
    for (let r = 1; r <= rounds.length; r++) {
      const res = await fetch(`${APP}/audio/emotion/${id}-r${r}.wav`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (!res.ok || !(res.headers.get('content-type') || '').includes('audio') || buf.length < 8000) {
        missingAudio.push(`${id}-r${r}`);
      }
    }
  }
  check(
    missingAudio.length === 0,
    `24 条预生成情境故事音频可访问（${missingAudio.length ? `缺 ${missingAudio.join('、')}` : 'emo-01-r1 … emo-08-r3'}）`,
  );
  await goto('g/emotion');
  const count = await ev(`document.querySelectorAll('button[aria-label^="第"]').length`);
  check(count === 8, `关卡列表 ${count} 关`);
  await goto('g/emotion/play/emo-01');
  await installVoiceSpy();
  check(
    await ev(`Boolean(document.querySelector('button[aria-label^="听一听故事："]'))`),
    '情境句旁边有「听一听」按钮',
  );
  // 点「听一听」应优先播本机预生成的 sugar_voice_c3 音频
  await realClickAria('听一听故事：');
  await sleep(320);
  const played = (await ev(`window.__playedVoice || []`)) || [];
  check(
    played[played.length - 1] === '/audio/emotion/emo-01-r1.wav',
    `点「听一听」播出预生成情境音频（${played[played.length - 1] || '无'}）`,
  );
  // 降级：音频播不出来时退回浏览器朗读，不打断答题
  await ev(`(() => {
    window.__tts = [];
    HTMLMediaElement.prototype.play = function () { return Promise.reject(new Error('blocked')); };
    try { window.speechSynthesis.speak = function (u) { window.__tts.push(u.text); }; } catch (e) {}
    return true;
  })()`);
  await realClickAria('听一听故事：');
  await sleep(280);
  const tts = (await ev(`window.__tts || []`)) || [];
  check(
    tts.some((t) => t.includes('过生日')),
    `情境音频播不出时退回浏览器朗读（${(tts[0] || '无').slice(0, 16)}…）`,
  );
  for (const [id, rounds] of Object.entries(EMOTION_ROUNDS)) {
    await goto(`g/emotion/play/${id}`);
    if (id === 'emo-01') await shot('shots/new-emotion.png');
    let solved = 0;
    for (let r = 0; r < rounds.length; r++) {
      const cfg = rounds[r];
      if (id === 'emo-01' && r === 0) {
        const wrongFeel = cfg.feel === '生气' ? '开心' : '生气';
        await clickAria(`选「${wrongFeel}」`);
        await sleep(230);
        check((await mainText()).includes('再看看'), `认错心情只温和提示（选了「${wrongFeel}」）`);
        await sleep(400);
      }
      if (!cfg.act) {
        const ok = await clickAria(`选「${cfg.feel}」`);
        if (!ok) break;
        solved += 1;
        await sleep(1680);
        continue;
      }
      const okFeel = await clickAria(`选「${cfg.feel}」`);
      if (!okFeel) break;
      await sleep(1380);
      check((await mainText()).includes('如果是你，会怎么做？'), `${id} 第 ${r + 1} 题：认对心情后进入「可以怎么做」`);
      if (id === 'emo-05' && r === 0) {
        await shot('shots/new-emotion-act.png');
        const wrongAct = await ev(`(() => {
          const b = [...document.querySelectorAll('main button')].find((x) => {
            const l = x.getAttribute('aria-label') || '';
            return l.startsWith('选办法：') && l !== ${JSON.stringify('选办法：' + cfg.act)};
          });
          if (!b) return null;
          b.click();
          return b.getAttribute('aria-label');
        })()`);
        await sleep(230);
        check(
          Boolean(wrongAct) && (await mainText()).includes('再想一想'),
          `不太合适的办法不判错，只说原因再选（${wrongAct}）`,
        );
        await sleep(420);
      }
      const okAct = await clickAria(`选办法：${cfg.act}`);
      if (okAct) solved += 1;
      await sleep(1560);
    }
    check(solved === rounds.length, `${id} 完成 ${solved}/${rounds.length} 题`);
    await sleep(280);
    const title = await winTitle();
    check(title === '你是暖心小管家！', `${id} 通关：${title}`);
  }
}

/* 入口 */
const runners = {
  home: verifyHome,
  sort: verifySort,
  memory: verifyMemory,
  opposite: verifyOpposite,
  whisper: verifyWhisper,
  story: verifyStory,
  huddle: verifyHuddle,
  library: verifyLibrary,
  pattern: verifyPattern,
  path: verifyPath,
  balance: verifyBalance,
  patch: verifyPatch,
  relations: verifyRelations,
  emotion: verifyEmotion,
};

for (const [name, fn] of Object.entries(runners)) {
  if (!want(name)) continue;
  try {
    await fn();
  } catch (err) {
    stats.fail += 1;
    stats.fails.push(`${name} 运行异常`);
    console.log(`  ✗ ${name} 运行异常：${err.message}`);
  }
}

console.log(`\n结果：通过 ${stats.pass} 项，失败 ${stats.fail} 项`);
if (stats.fails.length) console.log('失败项：\n - ' + stats.fails.join('\n - '));
if (errors.length) {
  console.log(`\n浏览器运行时报错 ${errors.length} 条：`);
  console.log(errors.slice(0, 8).join('\n'));
}
const bad = stats.fail > 0 || errors.length > 0;
process.exitCode = bad ? 1 : 0;
ws.close();
