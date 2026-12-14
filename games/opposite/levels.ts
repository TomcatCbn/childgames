import { hashString, mulberry32, shuffle } from '@sdk/random';
import { OPPOSITE, type ActionId } from './actions';

/**
 * 「听做相反」关卡表。
 * - 中班（4–5 岁）：正口令 —— 听到什么，就选什么
 * - 大班（5–6 岁）：反口令 —— 听到什么，选相反的动作
 * 反口令的选项里故意保留「听到的那个动作」当干扰项：要管住手，先想一想再点。
 */
export type OppMode = 'same' | 'opposite';

export interface OppLevel {
  id: string;
  name: string;
  difficulty: number;
  mode: OppMode;
  rounds: number;
  options: number;
  pool: ActionId[];
  tip: string;
}

export interface OppRound {
  heard: ActionId;
  answer: ActionId;
  options: ActionId[];
}

export const MODE_LABEL: Record<OppMode, string> = {
  same: '正口令',
  opposite: '反口令',
};

const P4: ActionId[] = ['stand', 'squat', 'handsUp', 'handsDown'];
const P6: ActionId[] = [...P4, 'eyesOpen', 'eyesClosed'];
const P10: ActionId[] = [...P6, 'turnLeft', 'turnRight', 'nod', 'shake'];
export const OPP_POOL_ALL = P10;

export const OPP_LEVELS: OppLevel[] = [
  {
    id: 'opp-01',
    name: '听口令·照着做',
    difficulty: 1,
    mode: 'same',
    rounds: 4,
    options: 2,
    pool: P4,
    tip: '点一下喇叭听口令，再选一样的动作',
  },
  {
    id: 'opp-02',
    name: '四个动作听清楚',
    difficulty: 2,
    mode: 'same',
    rounds: 6,
    options: 3,
    pool: P4,
    tip: '口令只读一次，听清楚再选',
  },
  {
    id: 'opp-03',
    name: '眼睛也会做动作',
    difficulty: 2,
    mode: 'same',
    rounds: 8,
    options: 3,
    pool: P6,
    tip: '多了「睁眼」「闭眼」，别选错哦',
  },
  {
    id: 'opp-04',
    name: '十个动作选一个',
    difficulty: 3,
    mode: 'same',
    rounds: 8,
    options: 4,
    pool: P10,
    tip: '先听完整句口令，再慢慢找',
  },
  {
    id: 'opp-05',
    name: '反口令·做相反',
    difficulty: 3,
    mode: 'opposite',
    rounds: 6,
    options: 2,
    pool: P4,
    tip: '做相反的动作：听到「起立」要选「蹲下」',
  },
  {
    id: 'opp-06',
    name: '反口令·六个动作',
    difficulty: 4,
    mode: 'opposite',
    rounds: 8,
    options: 3,
    pool: P6,
    tip: '先在心里说出相反的动作，再去点',
  },
  {
    id: 'opp-07',
    name: '反口令·别被它骗了',
    difficulty: 4,
    mode: 'opposite',
    rounds: 8,
    options: 4,
    pool: P10,
    tip: '听到的动作也在选项里，别被它骗了',
  },
  {
    id: 'opp-08',
    name: '反口令大挑战',
    difficulty: 5,
    mode: 'opposite',
    rounds: 10,
    options: 4,
    pool: P10,
    tip: '十道题都做相反的动作，慢一点更准',
  },
];

/** 同一关同一 salt → 同一套题；重来时 salt + 1 换一套 */
export function buildRounds(level: OppLevel, salt = 0): OppRound[] {
  const rng = mulberry32(hashString(`${level.id}:${salt}`));
  const pool = level.pool;
  const rounds: OppRound[] = [];
  let last: ActionId | null = null;

  for (let r = 0; r < level.rounds; r++) {
    const ordered = shuffle(pool, rng);
    if (ordered[0] === last && ordered.length > 1) {
      [ordered[0], ordered[1]] = [ordered[1], ordered[0]];
    }
    const heard: ActionId = ordered[0];
    last = heard;

    const answer = level.mode === 'same' ? heard : OPPOSITE[heard];
    const isOpp = level.mode === 'opposite';
    const needExtra = level.options - (isOpp ? 2 : 1);
    const others = pool.filter((a) => a !== answer && a !== heard);
    const extra = shuffle(others, rng).slice(0, Math.max(0, needExtra));
    const base = isOpp ? [answer, heard, ...extra] : [answer, ...extra];
    rounds.push({ heard, answer, options: shuffle(base, rng) });
  }
  return rounds;
}
