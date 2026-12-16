/**
 * 「小机器人回家」关卡表。
 *
 * 坐标约定：[x, y]，x 向右、y 向下，左上角是 (0, 0)。
 * 每关只用方向指令规划一条从起点到终点的小路，不能穿过障碍；
 * 最短步数 parSteps 由 BFS 自动算出（写在 PATH_LEVELS 里），关卡数据改动后不用手动维护。
 */

export type Dir = 'up' | 'down' | 'left' | 'right';

export const DIRS: Dir[] = ['up', 'down', 'left', 'right'];

export const DIR_LABEL: Record<Dir, string> = {
  up: '向上',
  down: '向下',
  left: '向左',
  right: '向右',
};

export const DIR_ARROW: Record<Dir, string> = {
  up: '↑',
  down: '↓',
  left: '←',
  right: '→',
};

export const DX: Record<Dir, number> = { up: 0, down: 0, left: -1, right: 1 };
export const DY: Record<Dir, number> = { up: -1, down: 1, left: 0, right: 0 };

export interface PathLevelSeed {
  id: string;
  name: string;
  difficulty: number;
  tip: string;
  size: number;
  start: [number, number];
  goal: [number, number];
  walls: [number, number][];
  parTimeSec: number;
}

export interface PathLevel extends PathLevelSeed {
  /** 最短需要几步（BFS 算出） */
  parSteps: number;
}

const SEEDS: PathLevelSeed[] = [
  {
    id: 'path-01',
    name: '直线回家',
    difficulty: 0,
    tip: '机器人在左边，家在右边：想一想该往哪边走？',
    size: 3,
    start: [0, 1],
    goal: [2, 1],
    walls: [],
    parTimeSec: 40,
  },
  {
    id: 'path-02',
    name: '拐个弯',
    difficulty: 1,
    tip: '家和机器人在斜对面，先走哪边都可以，先拐一个弯。',
    size: 3,
    start: [0, 0],
    goal: [2, 2],
    walls: [[1, 1]],
    parTimeSec: 55,
  },
  {
    id: 'path-03',
    name: '绕过小石头',
    difficulty: 2,
    tip: '大石头挡在正中间，绕到旁边的小路再往下走。',
    size: 4,
    start: [1, 0],
    goal: [1, 3],
    walls: [[1, 1]],
    parTimeSec: 70,
  },
  {
    id: 'path-04',
    name: '穿过小桥',
    difficulty: 3,
    tip: '篱笆中间只有一个小口，找到小桥才能过去。',
    size: 4,
    start: [0, 1],
    goal: [3, 1],
    walls: [
      [1, 0],
      [1, 1],
      [1, 3],
    ],
    parTimeSec: 80,
  },
  {
    id: 'path-05',
    name: '绕过篱笆',
    difficulty: 3,
    tip: '篱笆很高，只能从最下面绕过去。先排好指令，再出发。',
    size: 5,
    start: [0, 0],
    goal: [4, 0],
    walls: [
      [2, 0],
      [2, 1],
      [2, 2],
      [2, 3],
    ],
    parTimeSec: 110,
  },
  {
    id: 'path-06',
    name: '弯弯的小路',
    difficulty: 4,
    tip: '两道篱笆交错着，小路像 Z 字一样弯。走到头再拐弯。',
    size: 5,
    start: [0, 0],
    goal: [4, 4],
    walls: [
      [1, 0],
      [1, 1],
      [1, 2],
      [3, 2],
      [3, 3],
      [3, 4],
    ],
    parTimeSec: 130,
  },
  {
    id: 'path-07',
    name: '绕到对岸',
    difficulty: 4,
    tip: '小河从中间一直流到上面，只有最下面的小桥能过河。',
    size: 5,
    start: [0, 2],
    goal: [4, 2],
    walls: [
      [2, 0],
      [2, 1],
      [2, 2],
      [2, 3],
    ],
    parTimeSec: 110,
  },
  {
    id: 'path-08',
    name: '回家大挑战',
    difficulty: 5,
    tip: '两道篱笆、一条小路：先往下绕，再往上穿，最后才到家。',
    size: 5,
    start: [0, 0],
    goal: [4, 0],
    walls: [
      [1, 0],
      [1, 1],
      [1, 2],
      [3, 2],
      [3, 3],
      [3, 4],
    ],
    parTimeSec: 140,
  },
];

export function isWall(level: PathLevelSeed, x: number, y: number): boolean {
  return level.walls.some(([wx, wy]) => wx === x && wy === y);
}

/** 最短步数（BFS），不可达返回 -1 */
function shortestSteps(level: PathLevelSeed): number {
  const key = (x: number, y: number) => y * level.size + x;
  const seen = new Set<number>([key(level.start[0], level.start[1])]);
  let frontier: [number, number, number][] = [[level.start[0], level.start[1], 0]];
  while (frontier.length) {
    const nextFrontier: [number, number, number][] = [];
    for (const [x, y, d] of frontier) {
      if (x === level.goal[0] && y === level.goal[1]) return d;
      for (const dir of DIRS) {
        const nx = x + DX[dir];
        const ny = y + DY[dir];
        if (nx < 0 || ny < 0 || nx >= level.size || ny >= level.size) continue;
        if (isWall(level, nx, ny)) continue;
        const k = key(nx, ny);
        if (seen.has(k)) continue;
        seen.add(k);
        nextFrontier.push([nx, ny, d + 1]);
      }
    }
    frontier = nextFrontier;
  }
  return -1;
}

export const PATH_LEVELS: PathLevel[] = SEEDS.map((seed) => ({
  ...seed,
  parSteps: shortestSteps(seed),
}));

/** 每关的一条最短解（只给自检脚本核对用，不进游戏界面） */
export function solutionOf(level: PathLevelSeed): Dir[] | null {
  const key = (x: number, y: number) => y * level.size + x;
  const prev = new Map<number, { from: number | null; dir: Dir | null }>();
  prev.set(key(level.start[0], level.start[1]), { from: null, dir: null });
  const queue: [number, number][] = [[level.start[0], level.start[1]]];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    if (x === level.goal[0] && y === level.goal[1]) break;
    for (const dir of DIRS) {
      const nx = x + DX[dir];
      const ny = y + DY[dir];
      if (nx < 0 || ny < 0 || nx >= level.size || ny >= level.size) continue;
      if (isWall(level, nx, ny)) continue;
      const k = key(nx, ny);
      if (prev.has(k)) continue;
      prev.set(k, { from: key(x, y), dir });
      queue.push([nx, ny]);
    }
  }
  const goalKey = key(level.goal[0], level.goal[1]);
  if (!prev.has(goalKey)) return null;
  const rev: Dir[] = [];
  let cur: number | null = goalKey;
  while (cur !== null) {
    const step: { from: number | null; dir: Dir | null } | undefined = prev.get(cur);
    if (!step) break;
    if (step.dir) rev.push(step.dir);
    cur = step.from;
  }
  return rev.reverse();
}
