#!/usr/bin/env node
/**
 * 生成 4×4 图形数独关卡（给大班小朋友）。
 *
 * 两道质量门槛，缺一不可：
 *   1. 唯一解        —— 填满且不重复，答案只能有一个；
 *   2. 唯一候选可解  —— 全程只用「这格只剩一个图形」这种排除法就能走完，
 *                       不需要猜、不需要试错。5 岁孩子靠猜会受挫，这一条比难度更重要。
 *
 * 用法：npm run gen:sudoku           只打印统计，不写文件
 *       npm run gen:sudoku -- --write 写入 games/sudoku/levels.json
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const N = 4;
const CELLS = N * N;

/** 固定种子 → 每次生成结果一致，避免关卡在 CI 里抖动 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const rowOf = (i) => Math.floor(i / N);
const colOf = (i) => i % N;
const boxOf = (i) => Math.floor(rowOf(i) / 2) * 2 + Math.floor(colOf(i) / 2);

/** 27 个「不能重复」的单元：4 行 + 4 列 + 4 宫 */
const UNITS = (() => {
  const units = [];
  for (let r = 0; r < N; r++) {
    const u = [];
    for (let c = 0; c < N; c++) u.push(r * N + c);
    units.push(u);
  }
  for (let c = 0; c < N; c++) {
    const u = [];
    for (let r = 0; r < N; r++) u.push(r * N + c);
    units.push(u);
  }
  for (let b = 0; b < N; b++) {
    const u = [];
    for (let i = 0; i < CELLS; i++) if (boxOf(i) === b) u.push(i);
    units.push(u);
  }
  return units;
})();

/** 每个格子所属的 3 个单元 */
const UNITS_OF = Array.from({ length: CELLS }, (_, i) =>
  UNITS.filter((u) => u.includes(i)),
);

const PEERS = Array.from({ length: CELLS }, (_, i) => {
  const set = new Set();
  for (const u of UNITS_OF[i]) for (const j of u) if (j !== i) set.add(j);
  return [...set];
});

function candidates(board, i) {
  const used = new Set();
  for (const p of PEERS[i]) if (board[p] >= 0) used.add(board[p]);
  const out = [];
  for (let v = 0; v < N; v++) if (!used.has(v)) out.push(v);
  return out;
}

/** 随机填一个完整合法解 */
function makeSolution(rng) {
  const board = new Array(CELLS).fill(-1);
  const order = [...Array(N).keys()];
  const bt = (k) => {
    if (k === CELLS) return true;
    const cand = candidates(board, k);
    shuffle(cand, rng);
    for (const v of cand) {
      board[k] = v;
      if (bt(k + 1)) return true;
      board[k] = -1;
    }
    return false;
  };
  if (!bt(0)) throw new Error('生成失败：无法填出完整解');
  void order;
  return board;
}

/** 数解个数，超过 limit 提前返回 */
function countSolutions(board, limit = 2) {
  const work = board.slice();
  let count = 0;
  const bt = () => {
    let best = -1;
    let bestCand = null;
    for (let i = 0; i < CELLS; i++) {
      if (work[i] >= 0) continue;
      const c = candidates(work, i);
      if (c.length === 0) return;
      if (!bestCand || c.length < bestCand.length) {
        best = i;
        bestCand = c;
        if (c.length === 1) break;
      }
    }
    if (best === -1) {
      count++;
      return;
    }
    for (const v of bestCand) {
      work[best] = v;
      bt();
      work[best] = -1;
      if (count >= limit) return;
    }
  };
  bt();
  return count;
}

/**
 * 只用排除法（唯一候选 / 单元内唯一位置）能否一路填完。
 * 返回 false 说明这题需要「猜」，不适合小朋友。
 */
function solvableBySingles(board) {
  const work = board.slice();
  for (;;) {
    let progress = false;

    // 1) 裸唯一：这一格只剩一个候选
    for (let i = 0; i < CELLS; i++) {
      if (work[i] >= 0) continue;
      const c = candidates(work, i);
      if (c.length === 1) {
        work[i] = c[0];
        progress = true;
      }
    }
    if (progress) continue;

    // 2) 隐藏唯一：某个图形在本行/列/宫里只剩一个能放的位置
    for (const u of UNITS) {
      for (let v = 0; v < N; v++) {
        if (u.some((i) => work[i] === v)) continue;
        const spots = u.filter((i) => work[i] < 0 && candidates(work, i).includes(v));
        if (spots.length === 1) {
          work[spots[0]] = v;
          progress = true;
        }
      }
    }
    if (!progress) break;
  }
  return work.every((v) => v >= 0);
}

/** 从满解里贪心挖空，每挖一格都复查两道门槛 */
function carve(solution, target, rng) {
  const board = solution.slice();
  let givens = CELLS;
  const order = shuffle([...Array(CELLS).keys()], rng);
  for (const i of order) {
    if (givens <= target) break;
    const backup = board[i];
    board[i] = -1;
    if (countSolutions(board, 2) === 1 && solvableBySingles(board)) {
      givens--;
    } else {
      board[i] = backup;
    }
  }
  return { board, givens };
}

const NAMES = [
  '小狗', '小猫', '小兔', '小熊', '小鸡', '小鱼', '小鸭', '小马',
  '小羊', '小猪', '小牛', '小虎', '小猴', '小象', '小鹿', '小狐',
  '小企鹅', '小狮子', '小青蛙', '小蜜蜂', '小蜗牛', '小乌龟', '小海豚', '小松鼠',
];

const TIPS = [
  '每行每列每宫各出现一次',
  '先找只剩一个空格的格子',
  '这行少了哪个就放哪个',
  '先看小方格，再找行列',
  '先填最容易的，再推难的',
  '一步一步排除，不用猜',
];

const PALETTES = ['p0', 'p1', 'p2', 'p3'];

const PLAN = [
  { difficulty: 0, count: 4, givens: 12 },
  { difficulty: 1, count: 5, givens: 10 },
  { difficulty: 2, count: 5, givens: 9 },
  { difficulty: 3, count: 4, givens: 8 },
  { difficulty: 4, count: 3, givens: 7 },
  { difficulty: 5, count: 3, givens: 6 },
];

function buildLevel({ difficulty, givens: target }, rng, seedOffset) {
  let best = null;
  for (let attempt = 0; attempt < 600; attempt++) {
    const solution = makeSolution(rng);
    const { board, givens } = carve(solution, target, rng);
    if (!best || givens < best.givens) best = { board, givens, solution };
    if (givens <= target) break;
  }
  if (!best) throw new Error('生成失败');
  void seedOffset;
  return best;
}

function main() {
  const write = process.argv.includes('--write');
  const rng = mulberry32(20260501);
  const levels = [];
  let n = 0;

  for (const plan of PLAN) {
    for (let k = 0; k < plan.count; k++) {
      const { board, givens, solution } = buildLevel(plan, rng, n);
      const blanks = CELLS - givens;
      levels.push({
        id: `sd-${String(n + 1).padStart(2, '0')}`,
        name: NAMES[n % NAMES.length],
        difficulty: plan.difficulty,
        palette: PALETTES[n % PALETTES.length],
        tip: TIPS[plan.difficulty],
        /** -1 表示空格，其余为图形序号 0..3 */
        givens: board,
        solution,
        blanks,
        parSteps: blanks,
        parTimeSec: 20 + blanks * 8,
      });
      n++;
    }
  }

  const summary = {};
  for (const l of levels) summary[l.difficulty] = (summary[l.difficulty] ?? 0) + 1;

  // 自检：每关唯一解 + 可排除法解 + 空格数与 parSteps 一致
  let bad = 0;
  for (const l of levels) {
    if (countSolutions(l.givens, 2) !== 1) {
      console.error(`✗ ${l.id} 解不唯一`);
      bad++;
    }
    if (!solvableBySingles(l.givens)) {
      console.error(`✗ ${l.id} 需要猜，不适合小朋友`);
      bad++;
    }
    const filled = l.givens.filter((v) => v >= 0).length;
    if (filled !== CELLS - l.blanks) {
      console.error(`✗ ${l.id} 空格数不符`);
      bad++;
    }
  }

  console.log(`关卡 ${levels.length} 关，难度分布 ${JSON.stringify(summary)}`);
  console.log(
    '提示数：' + levels.map((l) => CELLS - l.blanks).join(' '),
  );
  if (bad > 0) {
    console.error(`✗ ${bad} 项自检失败，未写入`);
    process.exitCode = 1;
    return;
  }
  console.log('✓ 全部关卡唯一解、且只用排除法可解');

  if (write) {
    const out = fileURLToPath(new URL('../games/sudoku/levels.json', import.meta.url));
    writeFileSync(
      out,
      JSON.stringify({ gameId: 'sudoku', generatedAt: new Date().toISOString(), levels }, null, 2) + '\n',
      'utf8',
    );
    console.log(`→ 已写入 ${out}`);
  } else {
    console.log('（只做了自检，加 --write 才会写文件）');
  }
}

main();
