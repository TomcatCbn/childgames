import { hashString, mulberry32, shuffle } from '@sdk/random';

/**
 * 「谁和谁一对」关卡与题目。
 *
 * 两类题：
 * - pair（配对）：若干张图卡正面朝上，点两张「是好朋友」的卡配成一对
 *   （从一眼能看出的生活关系，到「毛毛虫—蝴蝶」「向日葵—太阳」这类需要想一想的联系）；
 * - odd（找不同类）：四张图卡里选出「不是一伙的」那一张，选对后说出理由。
 *
 * 图卡用常见 emoji；每局的位置由 seed 洗牌，刷新不换题，再玩一次才换位置。
 */

export type RelMode = 'pair' | 'odd' | 'mix';

export type RelSpec =
  | { kind: 'pair'; pairs: [string, string][] }
  | { kind: 'odd'; options: string[]; odd: number; group: string; reason: string };

export interface RelLevel {
  id: string;
  name: string;
  difficulty: number;
  tip: string;
  mode: RelMode;
  rounds: RelSpec[];
  parTimeSec: number;
}

/** 配对 → 「为什么是一对」的一句话说明（key 是两个 emoji 用 | 连接，顺序不限） */
export const PAIR_LIBRARY: [string, string, string][] = [
  ['🥕', '🐰', '小兔子最爱吃胡萝卜'],
  ['🐔', '🥚', '母鸡会下蛋'],
  ['🔑', '🔒', '钥匙能打开锁'],
  ['☔', '🌧️', '下雨了要打伞'],
  ['🍚', '🥢', '吃饭要用筷子'],
  ['🧦', '👣', '袜子穿在小脚上'],
  ['🚗', '🛣️', '汽车在马路上开'],
  ['🐝', '🌸', '蜜蜂在花丛里采蜜'],
  ['🐮', '🥛', '奶牛能挤出牛奶'],
  ['🌱', '💧', '小苗要喝水才长大'],
  ['🐦', '🌳', '小鸟在树上做窝'],
  ['✏️', '📄', '铅笔在纸上写字'],
  ['🎨', '🖌️', '调色盘配画笔'],
  ['🍎', '🌳', '苹果长在树上'],
  ['👓', '👀', '眼镜戴在眼睛上'],
  ['🐛', '🦋', '毛毛虫会变成蝴蝶'],
  ['🐘', '🥜', '大象爱吃花生'],
  ['🌻', '☀️', '向日葵朝着太阳'],
  ['🐼', '🎋', '熊猫爱吃竹子'],
];

const WHY = new Map<string, string>();
for (const [a, b, why] of PAIR_LIBRARY) {
  WHY.set(`${a}|${b}`, why);
  WHY.set(`${b}|${a}`, why);
}

export function pairWhy(a: string, b: string): string {
  return WHY.get(`${a}|${b}`) ?? '它们是好朋友';
}

export const REL_LEVELS: RelLevel[] = [
  {
    id: 'rel-01',
    name: '谁和谁一对',
    difficulty: 0,
    tip: '点一张图卡，再点它需要的那一张，两张都配对就住在一起啦。',
    mode: 'pair',
    rounds: [
      {
        kind: 'pair',
        pairs: [
          ['🐰', '🥕'],
          ['🐔', '🥚'],
          ['🔑', '🔒'],
        ],
      },
    ],
    parTimeSec: 50,
  },
  {
    id: 'rel-02',
    name: '生活好朋友',
    difficulty: 1,
    tip: '想一想：每样东西平时是和谁一起出现的？',
    mode: 'pair',
    rounds: [
      {
        kind: 'pair',
        pairs: [
          ['☔', '🌧️'],
          ['🍚', '🥢'],
          ['🧦', '👣'],
        ],
      },
    ],
    parTimeSec: 55,
  },
  {
    id: 'rel-03',
    name: '大自然的好朋友',
    difficulty: 2,
    tip: '图卡变多了（4 对 8 张）：小动物、植物和它们需要的东西。',
    mode: 'pair',
    rounds: [
      {
        kind: 'pair',
        pairs: [
          ['🐝', '🌸'],
          ['🐮', '🥛'],
          ['🌱', '💧'],
          ['🐦', '🌳'],
        ],
      },
    ],
    parTimeSec: 70,
  },
  {
    id: 'rel-04',
    name: '动动小脑筋',
    difficulty: 2,
    tip: '有的好朋友不会挨在一起，要动脑筋想一想它们的用处。',
    mode: 'pair',
    rounds: [
      {
        kind: 'pair',
        pairs: [
          ['✏️', '📄'],
          ['🎨', '🖌️'],
          ['🍎', '🌳'],
          ['👓', '👀'],
        ],
      },
    ],
    parTimeSec: 80,
  },
  {
    id: 'rel-05',
    name: '哪个不是一伙的',
    difficulty: 3,
    tip: '四张图卡里，有三张是同一类，找出一张不是的。',
    mode: 'odd',
    rounds: [
      { kind: 'odd', options: ['🍎', '🍌', '🍇', '🚗'], odd: 3, group: '水果', reason: '汽车不是水果，不能吃' },
      { kind: 'odd', options: ['🐶', '🐱', '🥕', '🐰'], odd: 2, group: '小动物', reason: '胡萝卜不是小动物，它是小兔子爱吃的蔬菜' },
      { kind: 'odd', options: ['🍓', '👕', '👖', '🧦'], odd: 0, group: '衣服', reason: '草莓不是衣服，它是水果' },
      { kind: 'odd', options: ['🚗', '🐟', '🚌', '🚲'], odd: 1, group: '车子', reason: '小鱼生活在水里，它不是车子' },
    ],
    parTimeSec: 80,
  },
  {
    id: 'rel-06',
    name: '谁和谁更配',
    difficulty: 3,
    tip: '这些好朋友的关系藏得深一点：谁长大了会变成谁？谁最爱吃什么？',
    mode: 'pair',
    rounds: [
      {
        kind: 'pair',
        pairs: [
          ['🐛', '🦋'],
          ['🐘', '🥜'],
          ['🌻', '☀️'],
          ['🐼', '🎋'],
        ],
      },
    ],
    parTimeSec: 80,
  },
  {
    id: 'rel-07',
    name: '找不同类·升级',
    difficulty: 4,
    tip: '先想一想另外三张有什么共同的名字，再选出不一样的那一张。',
    mode: 'odd',
    rounds: [
      { kind: 'odd', options: ['⚽', '🧸', '🍌', '🎈'], odd: 2, group: '玩具', reason: '香蕉不是玩具，它是水果' },
      { kind: 'odd', options: ['🥄', '🥢', '🍴', '🐶'], odd: 3, group: '餐具', reason: '小狗不是餐具，它是小动物' },
      { kind: 'odd', options: ['🛋️', '🛏️', '🚪', '🍓'], odd: 3, group: '家具', reason: '草莓不是家具，它是水果' },
      { kind: 'odd', options: ['🌞', '🌙', '⭐', '🐟'], odd: 3, group: '天上的', reason: '小鱼生活在水里，不在天上' },
    ],
    parTimeSec: 95,
  },
  {
    id: 'rel-08',
    name: '配对与分类大挑战',
    difficulty: 5,
    tip: '先配对，再找不同类：看清这一题问的是什么，再动脑想一想。',
    mode: 'mix',
    rounds: [
      {
        kind: 'pair',
        pairs: [
          ['🧦', '👣'],
          ['🐮', '🥛'],
          ['🐦', '🌳'],
        ],
      },
      { kind: 'odd', options: ['⚽', '🧸', '🍌', '🎈'], odd: 2, group: '玩具', reason: '香蕉不是玩具，它是水果' },
      { kind: 'odd', options: ['🚌', '🚗', '🐟', '🚲'], odd: 2, group: '车子', reason: '小鱼不是车，它生活在水里' },
      { kind: 'odd', options: ['👕', '🍓', '👖', '🧦'], odd: 1, group: '衣服', reason: '草莓不是衣服，它是水果' },
    ],
    parTimeSec: 130,
  },
];

export interface PairCard {
  emoji: string;
  /** 同一对的卡 pair 值相同 */
  pair: number;
  why: string;
}

export type RelRound =
  | { kind: 'pair'; cards: PairCard[]; pairs: number }
  | { kind: 'odd'; options: string[]; answer: string; group: string; reason: string };

export function buildRelRounds(level: RelLevel, salt = 0): RelRound[] {
  return level.rounds.map((spec, i) => {
    const rng = mulberry32(hashString(`${level.id}:${salt}:${i}`));
    if (spec.kind === 'pair') {
      const cards: PairCard[] = [];
      spec.pairs.forEach(([a, b], pi) => {
        const why = pairWhy(a, b);
        cards.push({ emoji: a, pair: pi, why });
        cards.push({ emoji: b, pair: pi, why });
      });
      return { kind: 'pair', cards: shuffle(cards, rng), pairs: spec.pairs.length };
    }
    return {
      kind: 'odd',
      options: shuffle(spec.options, rng),
      answer: spec.options[spec.odd],
      group: spec.group,
      reason: spec.reason,
    };
  });
}
