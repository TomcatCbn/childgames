import { hashString, mulberry32, sample, shuffle } from '@sdk/random';

/**
 * 「悄悄话传声筒」题库：小兔要把一串图案按顺序悄悄传给小熊。
 * 数字化改编保留了原游戏的「记清楚 + 按顺序原样传下去」，
 * 两种看法对应两条难度线：一起看（整体记忆）和 一个传一个（顺序记忆）。
 */
export const WHISPER_POOL = ['🍎', '🍌', '🍇', '🍉', '🍓', '🍊', '🐰', '🐱', '🐼', '🐸', '🚗', '🎈'];

export type RevealMode = 'together' | 'one-by-one';

export interface WhisperLevel {
  id: string;
  name: string;
  difficulty: number;
  len: number;
  rounds: number;
  reveal: RevealMode;
  /** 一起看时亮屏的毫秒数 */
  showMs: number;
  /** 一个传一个时每个图案停留的毫秒数 */
  itemMs: number;
  /** 选项里混入几个干扰图案 */
  extra: number;
  tip: string;
  parTimeSec: number;
}

export const WHISPER_LEVELS: WhisperLevel[] = [
  {
    id: 'whisper-01',
    name: '三个图案·一起看',
    difficulty: 1,
    len: 3,
    rounds: 2,
    reveal: 'together',
    showMs: 3600,
    itemMs: 0,
    extra: 1,
    tip: '记住 3 个图案和顺序，再按顺序点出来',
    parTimeSec: 30,
  },
  {
    id: 'whisper-02',
    name: '三个图案·一个传一个',
    difficulty: 2,
    len: 3,
    rounds: 3,
    reveal: 'one-by-one',
    showMs: 0,
    itemMs: 1100,
    extra: 2,
    tip: '一个接一个传过来，记住谁在前、谁在后',
    parTimeSec: 35,
  },
  {
    id: 'whisper-03',
    name: '四个图案·一起看',
    difficulty: 2,
    len: 4,
    rounds: 3,
    reveal: 'together',
    showMs: 4600,
    itemMs: 0,
    extra: 2,
    tip: '四个图案，从左往右记住顺序',
    parTimeSec: 40,
  },
  {
    id: 'whisper-04',
    name: '四个图案·一个传一个',
    difficulty: 3,
    len: 4,
    rounds: 3,
    reveal: 'one-by-one',
    showMs: 0,
    itemMs: 1200,
    extra: 2,
    tip: '一边看一边在心里念：第一个是谁，第二个是谁…',
    parTimeSec: 45,
  },
  {
    id: 'whisper-05',
    name: '五个图案·一起看',
    difficulty: 3,
    len: 5,
    rounds: 3,
    reveal: 'together',
    showMs: 5600,
    itemMs: 0,
    extra: 3,
    tip: '五个图案有点多，可以两两记：前两个、后三个',
    parTimeSec: 55,
  },
  {
    id: 'whisper-06',
    name: '五个图案·一个传一个',
    difficulty: 4,
    len: 5,
    rounds: 3,
    reveal: 'one-by-one',
    showMs: 0,
    itemMs: 1300,
    extra: 3,
    tip: '干扰的图案变多了，看准再点',
    parTimeSec: 60,
  },
  {
    id: 'whisper-07',
    name: '六个图案·一起看',
    difficulty: 4,
    len: 6,
    rounds: 2,
    reveal: 'together',
    showMs: 6600,
    itemMs: 0,
    extra: 3,
    tip: '六个图案，先记开头和结尾，再记中间',
    parTimeSec: 70,
  },
  {
    id: 'whisper-08',
    name: '六个图案·传声筒大挑战',
    difficulty: 5,
    len: 6,
    rounds: 3,
    reveal: 'one-by-one',
    showMs: 0,
    itemMs: 1400,
    extra: 4,
    tip: '一个一个传过来，看你能记住几个',
    parTimeSec: 90,
  },
];

export interface WhisperRound {
  seq: string[];
  palette: string[];
}

/** 同一关同一 salt → 同一套悄悄话；重来换一套 */
export function buildWhisperRounds(level: WhisperLevel, salt = 0): WhisperRound[] {
  const rng = mulberry32(hashString(`${level.id}:${salt}`));
  const rounds: WhisperRound[] = [];
  for (let r = 0; r < level.rounds; r++) {
    const picked = sample(WHISPER_POOL, level.len + level.extra, rng);
    rounds.push({ seq: picked.slice(0, level.len), palette: shuffle(picked, rng) });
  }
  return rounds;
}
