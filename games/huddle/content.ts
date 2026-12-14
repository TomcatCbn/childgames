import { hashString, mulberry32, shuffle } from '@sdk/random';

/**
 * 「图形抱团」关卡表：听口令「N 个抱一团」，点出正好 N 个图形宝宝再按按钮。
 * 数字化改编保留了原户外游戏的「听数字 + 按数抱团」，把跑动换成点选，室内也能玩。
 * 每轮总数都能被团的大小整除，保证最后正好抱完、不会落下零头。
 */
export type HugShape = 'circle' | 'square' | 'triangle' | 'star' | 'heart' | 'hex';

export interface HugColor {
  id: string;
  fill: string;
  stroke: string;
}

export const HUG_SHAPES: HugShape[] = ['circle', 'square', 'triangle', 'star', 'heart', 'hex'];

export const HUG_COLORS: HugColor[] = [
  { id: 'pink', fill: '#f472b6', stroke: '#be185d' },
  { id: 'violet', fill: '#a78bfa', stroke: '#6d28d9' },
  { id: 'amber', fill: '#fbbf24', stroke: '#b45309' },
  { id: 'teal', fill: '#2dd4bf', stroke: '#0f766e' },
  { id: 'sky', fill: '#60a5fa', stroke: '#1d4ed8' },
  { id: 'green', fill: '#4ade80', stroke: '#15803d' },
];

export interface HugRound {
  count: number;
  size: number;
}

export interface HuddleLevel {
  id: string;
  name: string;
  difficulty: number;
  tip: string;
  rounds: HugRound[];
  parTimeSec: number;
}

export const HUDDLE_LEVELS: HuddleLevel[] = [
  {
    id: 'hug-01',
    name: '两个两个抱',
    difficulty: 1,
    tip: '听到「2 个抱一团」，点出正好 2 个宝宝，再按「抱一团」',
    rounds: [
      { count: 6, size: 2 },
      { count: 6, size: 2 },
    ],
    parTimeSec: 40,
  },
  {
    id: 'hug-02',
    name: '三个三个抱',
    difficulty: 2,
    tip: '3 个抱一团：数清楚再按按钮',
    rounds: [
      { count: 6, size: 3 },
      { count: 6, size: 2 },
    ],
    parTimeSec: 45,
  },
  {
    id: 'hug-03',
    name: '一会儿两个，一会儿三个',
    difficulty: 2,
    tip: '每一轮的口令不一样，先看清楚再点',
    rounds: [
      { count: 8, size: 2 },
      { count: 6, size: 3 },
    ],
    parTimeSec: 50,
  },
  {
    id: 'hug-04',
    name: '三个和四个',
    difficulty: 3,
    tip: '先点 3 个抱一团，剩下的宝宝再接着抱',
    rounds: [
      { count: 9, size: 3 },
      { count: 8, size: 4 },
    ],
    parTimeSec: 55,
  },
  {
    id: 'hug-05',
    name: '十个宝宝',
    difficulty: 3,
    tip: '10 个宝宝，两个两个抱——一共能抱几团？',
    rounds: [
      { count: 10, size: 2 },
      { count: 9, size: 3 },
    ],
    parTimeSec: 60,
  },
  {
    id: 'hug-06',
    name: '四个五个抱',
    difficulty: 4,
    tip: '4 个抱一团、5 个抱一团，点的时候数出声也可以',
    rounds: [
      { count: 12, size: 4 },
      { count: 10, size: 5 },
    ],
    parTimeSec: 70,
  },
  {
    id: 'hug-07',
    name: '十二个宝宝',
    difficulty: 4,
    tip: '12 个宝宝：先 3 个一抱，再 4 个一抱',
    rounds: [
      { count: 12, size: 3 },
      { count: 12, size: 4 },
    ],
    parTimeSec: 80,
  },
  {
    id: 'hug-08',
    name: '抱团大挑战',
    difficulty: 5,
    tip: '三轮口令都不一样：2 个、3 个、4 个，慢慢数',
    rounds: [
      { count: 12, size: 2 },
      { count: 12, size: 3 },
      { count: 12, size: 4 },
    ],
    parTimeSec: 95,
  },
];

export interface HugChar {
  id: number;
  shape: HugShape;
  color: HugColor;
}

/** 同一关同一轮 → 同一群宝宝（图形与颜色错开排，不靠颜色也能数） */
export function makeChars(levelId: string, roundIdx: number, count: number): HugChar[] {
  const rng = mulberry32(hashString(`${levelId}:${roundIdx}`));
  const shapes = shuffle(HUG_SHAPES, rng);
  const offset = Math.floor(rng() * HUG_COLORS.length);
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    shape: shapes[i % shapes.length],
    color: HUG_COLORS[(i + offset) % HUG_COLORS.length],
  }));
}
