import { hashString, mulberry32, shuffle } from '@sdk/random';

/**
 * 「翻翻乐」的题库与关卡表。
 * 图卡正面用系统 emoji（不依赖图片资源、离线可用、手机上全是彩色的）。
 * 只挑 Emoji 12 之前就有的常见图案，老设备也认得出来。
 */
export type EmojiSet = 'fruits' | 'animals' | 'things' | 'mixed';

export const EMOJI_POOLS: Record<EmojiSet, string[]> = {
  fruits: ['🍎', '🍌', '🍇', '🍉', '🍓', '🍊', '🍑', '🍍', '🥝', '🍒'],
  animals: ['🐶', '🐱', '🐰', '🐸', '🐼', '🦊', '🐯', '🐷', '🐵', '🐨'],
  things: ['🚗', '🚀', '🎈', '⭐', '🌈', '🦋', '🐝', '🌸', '🍄', '⚽'],
  mixed: ['🍎', '🐰', '🚗', '⭐', '🐼', '🍌', '🎈', '🦋', '🍓', '🐸'],
};

export interface MemoryLevel {
  id: string;
  name: string;
  difficulty: number;
  pairs: number;
  set: EmojiSet;
  tip: string;
  parTimeSec: number;
}

export const MEMORY_LEVELS: MemoryLevel[] = [
  {
    id: 'mem-01',
    name: '水果朋友',
    difficulty: 1,
    pairs: 6,
    set: 'fruits',
    tip: '一次翻两张，一样的就收走',
    parTimeSec: 50,
  },
  {
    id: 'mem-02',
    name: '农场伙伴',
    difficulty: 1,
    pairs: 6,
    set: 'animals',
    tip: '记住刚才翻到的图案在哪个位置',
    parTimeSec: 55,
  },
  {
    id: 'mem-03',
    name: '八对藏宝',
    difficulty: 2,
    pairs: 8,
    set: 'things',
    tip: '先翻边角，还是先翻中间？',
    parTimeSec: 75,
  },
  {
    id: 'mem-04',
    name: '森林朋友',
    difficulty: 3,
    pairs: 8,
    set: 'animals',
    tip: '翻中一对，用这个词说一句话',
    parTimeSec: 80,
  },
  {
    id: 'mem-05',
    name: '十对图卡',
    difficulty: 4,
    pairs: 10,
    set: 'mixed',
    tip: '慢慢来，记住位置比翻得快更重要',
    parTimeSec: 100,
  },
  {
    id: 'mem-06',
    name: '十对大挑战',
    difficulty: 5,
    pairs: 10,
    set: 'things',
    tip: '可以点「2 人」邀请一个好朋友轮流翻',
    parTimeSec: 110,
  },
];

export interface CardDef {
  id: number;
  face: string;
}

/** 同一关 + 同一次重来 → 同一副牌；重开或重来才重新洗牌 */
export function buildDeck(level: MemoryLevel, runId: number): CardDef[] {
  const rng = mulberry32(hashString(`${level.id}:${runId}`));
  const faces = shuffle(EMOJI_POOLS[level.set], rng).slice(0, level.pairs);
  const cards: CardDef[] = [];
  faces.forEach((face, i) => {
    cards.push({ id: i * 2, face }, { id: i * 2 + 1, face });
  });
  return shuffle(cards, rng);
}

/** 3 星：翻牌次数 ≤ 对数的 1.4 倍；2 星：≤ 2 倍；否则 1 星 */
export function starsForMoves(pairs: number, moves: number): number {
  if (moves <= Math.ceil(pairs * 1.4)) return 3;
  if (moves <= Math.ceil(pairs * 2)) return 2;
  return 1;
}
