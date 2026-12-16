/**
 * 「数字天平」关卡表。
 *
 * 两种题型：
 * - compare（比多少）：左右两盘果子摆好，选「左边多 / 右边多 / 一样多」——练一一对应与数量比较；
 * - equalize（变一样多）：点 ＋/− 给两边加一个或拿走一个，直到两边一样多——练数的组成与守恒。
 *
 * 每盘最少 1 个（不能全拿走变成 0 = 0），最多 MAX_COUNT 个。
 */

export type BalanceKind = 'compare' | 'equalize';

export interface BalanceRound {
  kind: BalanceKind;
  left: number;
  right: number;
  emoji: string;
}

export interface BalanceLevel {
  id: string;
  name: string;
  difficulty: number;
  tip: string;
  mode: 'compare' | 'equalize' | 'mix';
  rounds: BalanceRound[];
  parTimeSec: number;
}

export const MAX_COUNT = 12;
export const MIN_COUNT = 1;

const c = (left: number, right: number, emoji: string): BalanceRound => ({
  kind: 'compare',
  left,
  right,
  emoji,
});
const e = (left: number, right: number, emoji: string): BalanceRound => ({
  kind: 'equalize',
  left,
  right,
  emoji,
});

export const BALANCE_LEVELS: BalanceLevel[] = [
  {
    id: 'bal-01',
    name: '谁多呀',
    difficulty: 0,
    tip: '两边都摆好了果子：哪边多？还是一样多？',
    mode: 'compare',
    rounds: [c(3, 2, '🍎'), c(2, 4, '🍊'), c(3, 3, '🍓')],
    parTimeSec: 40,
  },
  {
    id: 'bal-02',
    name: '再看一看',
    difficulty: 1,
    tip: '果子多了几个，一个一个对着数，别数漏哦。',
    mode: 'compare',
    rounds: [c(5, 3, '🍎'), c(4, 4, '🍊'), c(2, 6, '🍇'), c(6, 5, '🍓')],
    parTimeSec: 55,
  },
  {
    id: 'bal-03',
    name: '谁更多',
    difficulty: 2,
    tip: '差不多多的时候，要数得更仔细一点。',
    mode: 'compare',
    rounds: [c(8, 6, '🍎'), c(7, 7, '🍊'), c(5, 9, '🍓'), c(9, 8, '🍇')],
    parTimeSec: 70,
  },
  {
    id: 'bal-04',
    name: '变一样多',
    difficulty: 2,
    tip: '点 ＋ 给少的那边加一个，点 − 给多的那边拿走一个。',
    mode: 'equalize',
    rounds: [e(3, 1, '🍎'), e(2, 4, '🍊'), e(4, 2, '🍓')],
    parTimeSec: 60,
  },
  {
    id: 'bal-05',
    name: '变一样多·多一些',
    difficulty: 3,
    tip: '两边差得多了一点，加一加或者减一减都可以。',
    mode: 'equalize',
    rounds: [e(5, 2, '🍎'), e(3, 6, '🍊'), e(4, 7, '🍇'), e(6, 3, '🍓')],
    parTimeSec: 85,
  },
  {
    id: 'bal-06',
    name: '变一样多·大一些',
    difficulty: 4,
    tip: '数变大啦：先数清楚每边有几个，再想加还是减。',
    mode: 'equalize',
    rounds: [e(7, 4, '🍎'), e(5, 8, '🍊'), e(6, 2, '🍇'), e(8, 5, '🍓')],
    parTimeSec: 100,
  },
  {
    id: 'bal-07',
    name: '凑到十个',
    difficulty: 4,
    tip: '一共十个果子，分在家两边：想办法让两边一样多。',
    mode: 'equalize',
    rounds: [e(6, 4, '🍎'), e(7, 2, '🍊'), e(5, 1, '🍇'), e(8, 3, '🍓')],
    parTimeSec: 105,
  },
  {
    id: 'bal-08',
    name: '天平大挑战',
    difficulty: 5,
    tip: '一会儿比多少，一会儿变一样多，看清题目再动手。',
    mode: 'mix',
    rounds: [c(9, 7, '🍎'), e(6, 3, '🍊'), c(5, 5, '🍇'), e(8, 4, '🍓')],
    parTimeSec: 120,
  },
];
