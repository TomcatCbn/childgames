import { hashString, mulberry32, shuffle } from '@sdk/random';

/**
 * 「规律小火车」关卡与题目生成。
 *
 * 两类规律，都只看「车厢」就能推下一节：
 * - 循环（cycle）：ABAB / AABB / ABC / AAB…，找最小循环节，下一节 = 第 shown 位；
 * - 递增（count）：每节车厢里图案越来越多的 1、2、3…，下一节 = 再多 1 个。
 *
 * 每关题目由固定关卡配置 + 种子随机（levelId:salt:第几题）生成：
 * 刷新不换题，点「再玩一次」（salt+1）会换一批图案但规律不变。
 */

export const PATTERN_POOLS = {
  fruits: ['🍎', '🍌', '🍇', '🍉', '🍓', '🍊', '🍐', '🍑'],
  animals: ['🐰', '🐱', '🐼', '🐸', '🐶', '🐤', '🐻', '🦊'],
  mixed: ['⭐', '🌸', '🚗', '🎈', '🐟', '🌙', '🎁', '🍄'],
} as const;

export type PoolId = keyof typeof PATTERN_POOLS;

export interface PatternSpec {
  /** 循环规律：unit 是图案下标序列（0 = 池子里第一个），按 unit 循环 */
  unit?: number[];
  /** 循环规律：显示几节车厢 */
  shown?: number;
  /** 递增规律：每节车厢的图案个数，如 [1, 2, 3] */
  counts?: number[];
  /** 选项个数（含正确答案） */
  options: number;
}

export interface PatternLevel {
  id: string;
  name: string;
  difficulty: number;
  tip: string;
  pool: PoolId;
  rounds: PatternSpec[];
  parTimeSec: number;
}

export interface PatternRound {
  kind: 'cycle' | 'count';
  /** 已显示的车厢：每节车厢是一串图案（循环规律只有 1 个） */
  cars: string[][];
  answer: string[];
  /** 打乱后的选项，必定包含 answer */
  options: string[][];
}

export const PATTERN_LEVELS: PatternLevel[] = [
  {
    id: 'pat-01',
    name: '两节轮流',
    difficulty: 0,
    tip: '看一节、想一节：两种图案是轮着来的。',
    pool: 'fruits',
    rounds: [
      { unit: [0, 1], shown: 4, options: 2 },
      { unit: [0, 1], shown: 4, options: 2 },
      { unit: [0, 1], shown: 4, options: 2 },
    ],
    parTimeSec: 40,
  },
  {
    id: 'pat-02',
    name: '两个两个',
    difficulty: 1,
    tip: '同一种图案会连着出现两次，再换下一个。',
    pool: 'fruits',
    rounds: [
      { unit: [0, 0, 1, 1], shown: 4, options: 3 },
      { unit: [0, 0, 1, 1], shown: 4, options: 3 },
      { unit: [0, 0, 1, 1], shown: 4, options: 3 },
    ],
    parTimeSec: 55,
  },
  {
    id: 'pat-03',
    name: '换一批朋友',
    difficulty: 1,
    tip: '车厢变长了，还是一节隔一节地重复。',
    pool: 'animals',
    rounds: [
      { unit: [0, 1], shown: 6, options: 3 },
      { unit: [0, 1], shown: 6, options: 3 },
      { unit: [0, 1], shown: 6, options: 3 },
      { unit: [0, 1], shown: 6, options: 3 },
    ],
    parTimeSec: 70,
  },
  {
    id: 'pat-04',
    name: '三个一轮',
    difficulty: 2,
    tip: '三种图案排成一圈，数清楚谁先谁后。',
    pool: 'mixed',
    rounds: [
      { unit: [0, 1, 2], shown: 5, options: 3 },
      { unit: [0, 1, 2], shown: 5, options: 3 },
      { unit: [0, 1, 2], shown: 5, options: 3 },
      { unit: [0, 1, 2], shown: 8, options: 3 },
    ],
    parTimeSec: 85,
  },
  {
    id: 'pat-05',
    name: '两个一样一个不一样',
    difficulty: 3,
    tip: '两个一样的，再跟一个不一样的，看看重复到哪了。',
    pool: 'animals',
    rounds: [
      { unit: [0, 0, 1], shown: 5, options: 3 },
      { unit: [0, 0, 1], shown: 5, options: 3 },
      { unit: [0, 0, 1], shown: 8, options: 3 },
      { unit: [0, 0, 1], shown: 8, options: 3 },
    ],
    parTimeSec: 100,
  },
  {
    id: 'pat-06',
    name: '三个轮流转',
    difficulty: 3,
    tip: '三种图案轮流出现，选项也变多了，看仔细哦。',
    pool: 'fruits',
    rounds: [
      { unit: [0, 1, 2], shown: 6, options: 4 },
      { unit: [0, 1, 2], shown: 6, options: 4 },
      { unit: [0, 1, 2], shown: 9, options: 4 },
      { unit: [0, 1, 2], shown: 9, options: 4 },
    ],
    parTimeSec: 105,
  },
  {
    id: 'pat-07',
    name: '越变越多',
    difficulty: 4,
    tip: '数一数每节车厢里有几个，下一节会多几个？',
    pool: 'fruits',
    rounds: [
      { counts: [1, 2, 3], options: 3 },
      { counts: [1, 2, 3], options: 3 },
      { counts: [2, 3, 4], options: 3 },
    ],
    parTimeSec: 85,
  },
  {
    id: 'pat-08',
    name: '规律大挑战',
    difficulty: 5,
    tip: '循环、两个两个、越变越多都来了，一题一题看清楚。',
    pool: 'mixed',
    rounds: [
      { unit: [0, 0, 1], shown: 6, options: 4 },
      { unit: [0, 1, 2, 3], shown: 6, options: 4 },
      { unit: [0, 0, 1, 1], shown: 6, options: 4 },
      { counts: [1, 2, 3], options: 4 },
    ],
    parTimeSec: 135,
  },
];

function buildRound(level: PatternLevel, spec: PatternSpec, rng: () => number): PatternRound {
  const pool = PATTERN_POOLS[level.pool];

  if (spec.counts) {
    const emoji = shuffle(pool, rng)[0];
    const cars = spec.counts.map((n) => Array<string>(n).fill(emoji));
    const answerN = spec.counts[spec.counts.length - 1] + 1;
    const extras = [answerN - 1, answerN + 1, answerN + 2, answerN - 2, answerN + 3].filter(
      (n) => n > 0 && n !== answerN,
    );
    const counts = shuffle([answerN, ...extras.slice(0, spec.options - 1)], rng);
    return {
      kind: 'count',
      cars,
      answer: Array<string>(answerN).fill(emoji),
      options: counts.map((n) => Array<string>(n).fill(emoji)),
    };
  }

  const unit = spec.unit ?? [0, 1];
  const shown = spec.shown ?? 4;
  const width = Math.max(...unit) + 1;
  const picks = shuffle(pool, rng).slice(0, width);
  const at = (k: number) => picks[unit[k % unit.length]];
  const cars = Array.from({ length: shown }, (_, k) => [at(k)]);
  const answer = [at(shown)];
  const others = shuffle(
    pool.filter((e) => e !== answer[0]),
    rng,
  ).slice(0, Math.max(0, spec.options - 1));
  return {
    kind: 'cycle',
    cars,
    answer,
    options: shuffle([answer[0], ...others], rng).map((e) => [e]),
  };
}

export function buildPatternRounds(level: PatternLevel, salt = 0): PatternRound[] {
  return level.rounds.map((spec, i) =>
    buildRound(level, spec, mulberry32(hashString(`${level.id}:${salt}:${i}`))),
  );
}

/** 选项的说明文字：单个图案直接读，多个读「N 个 x」 */
export function optionLabel(car: string[]): string {
  return car.length > 1 ? `${car.length} 个 ${car[0]}` : car[0];
}
