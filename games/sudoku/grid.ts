/**
 * 4×4 图形数独的规则层：只管对错与候选，不认识 UI。
 * 值用 0..3 表示图形在本关配色里的序号，null 表示空格。
 */
export const N = 4;
export const CELLS = N * N;

export type Board = (number | null)[];

export const rowOf = (i: number) => Math.floor(i / N);
export const colOf = (i: number) => i % N;
export const boxOf = (i: number) => Math.floor(rowOf(i) / 2) * 2 + Math.floor(colOf(i) / 2);

/** 4 行 + 4 列 + 4 宫，共 12 个「不能重复」的单元 */
export const UNITS: number[][] = (() => {
  const units: number[][] = [];
  for (let r = 0; r < N; r++) {
    const u: number[] = [];
    for (let c = 0; c < N; c++) u.push(r * N + c);
    units.push(u);
  }
  for (let c = 0; c < N; c++) {
    const u: number[] = [];
    for (let r = 0; r < N; r++) u.push(r * N + c);
    units.push(u);
  }
  for (let b = 0; b < N; b++) {
    const u: number[] = [];
    for (let i = 0; i < CELLS; i++) if (boxOf(i) === b) u.push(i);
    units.push(u);
  }
  return units;
})();

/** 每个格子牵连的 9 个邻居：同行 3 + 同列 3 + 同宫 3 */
export const PEERS: number[][] = Array.from({ length: CELLS }, (_, i) => {
  const set = new Set<number>();
  for (const u of UNITS) if (u.includes(i)) for (const j of u) if (j !== i) set.add(j);
  return [...set];
});

export function blankBoard(givens: number[]): Board {
  return givens.map((v) => (v >= 0 ? v : null));
}

/** 所有「重复了」的格子：行/列/宫里同一图形出现两次以上 */
export function conflictSet(board: Board): Set<number> {
  const bad = new Set<number>();
  for (const u of UNITS) {
    const seen = new Map<number, number[]>();
    for (const i of u) {
      const v = board[i];
      if (v === null) continue;
      const list = seen.get(v) ?? [];
      list.push(i);
      seen.set(v, list);
    }
    for (const list of seen.values()) if (list.length > 1) for (const i of list) bad.add(i);
  }
  return bad;
}

export function candidatesFor(board: Board, i: number): number[] {
  const used = new Set<number>();
  for (const p of PEERS[i]) {
    const v = board[p];
    if (v !== null) used.add(v);
  }
  const out: number[] = [];
  for (let v = 0; v < N; v++) if (!used.has(v)) out.push(v);
  return out;
}

export function isSolved(board: Board): boolean {
  return board.every((v) => v !== null) && conflictSet(board).size === 0;
}

export function emptyCount(board: Board): number {
  return board.reduce<number>((n, v) => (v === null ? n + 1 : n), 0);
}

export function isGiven(givens: number[], i: number): boolean {
  return givens[i] >= 0;
}

/** 检查：放下去了但和答案不一样的格子 */
export function wrongCells(board: Board, solution: number[]): number[] {
  const out: number[] = [];
  board.forEach((v, i) => {
    if (v !== null && v !== solution[i]) out.push(i);
  });
  return out;
}

export type HintKind = 'cell' | 'row' | 'col' | 'box';

export interface Hint {
  idx: number;
  sym: number;
  kind: HintKind;
}

/**
 * 给小朋友的提示只走「排除法」：先说这一格只剩一个图形，
 * 再说这行/这列/这宫只有一格能放。实在没有就挑候选最少的。
 */
export function bestHint(board: Board): Hint | null {
  for (let i = 0; i < CELLS; i++) {
    if (board[i] !== null) continue;
    const c = candidatesFor(board, i);
    if (c.length === 1) return { idx: i, sym: c[0], kind: 'cell' };
  }

  for (let u = 0; u < UNITS.length; u++) {
    const unit = UNITS[u];
    for (let v = 0; v < N; v++) {
      if (unit.some((i) => board[i] === v)) continue;
      const spots = unit.filter((i) => board[i] === null && candidatesFor(board, i).includes(v));
      if (spots.length === 1) {
        return { idx: spots[0], sym: v, kind: u < 4 ? 'row' : u < 8 ? 'col' : 'box' };
      }
    }
  }

  let best = -1;
  let bestLen = Number.POSITIVE_INFINITY;
  for (let i = 0; i < CELLS; i++) {
    if (board[i] !== null) continue;
    const n = candidatesFor(board, i).length;
    if (n > 0 && n < bestLen) {
      best = i;
      bestLen = n;
    }
  }
  if (best < 0) return null;
  return { idx: best, sym: candidatesFor(board, best)[0], kind: 'cell' };
}

export function hintText(hint: Hint, label: string): string {
  switch (hint.kind) {
    case 'row':
      return `这一行只有一格能放「${label}」`;
    case 'col':
      return `这一列只有一格能放「${label}」`;
    case 'box':
      return `这个小方格只有一格能放「${label}」`;
    default:
      return `这一格只剩「${label}」可以放`;
  }
}
