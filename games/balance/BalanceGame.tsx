import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { Button } from '@ui/Button';
import { GameHeader } from '@ui/GameHeader';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import { BALANCE_LEVELS, MAX_COUNT, MIN_COUNT, type BalanceRound } from './content';

interface ResultInfo {
  stars: number;
  ms: number;
  steps: number;
  mistakes: number;
}

type ComparePick = 'left' | 'right' | 'same';

const COMPARE_COPY: Record<ComparePick, string> = {
  left: '左边多',
  right: '右边多',
  same: '一样多',
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function BalanceGame({ levelId, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => BALANCE_LEVELS.find((l) => l.id === levelId) ?? BALANCE_LEVELS[0],
    [levelId],
  );
  const rounds = level.rounds;

  const [runId, setRunId] = useState(0);
  const [idx, setIdx] = useState(0);
  const [left, setLeft] = useState(rounds[0].left);
  const [right, setRight] = useState(rounds[0].right);
  const [locked, setLocked] = useState(false);
  const [wrongPick, setWrongPick] = useState<ComparePick | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<ResultInfo | null>(null);

  const stats = useRef({ mistakes: 0, steps: 0, start: Date.now() });
  const roundWrong = useRef(0);
  const nextTimer = useRef<number | null>(null);
  const wrongTimer = useRef<number | null>(null);
  const msgTimer = useRef<number | null>(null);
  const done = result !== null;

  const round: BalanceRound = rounds[Math.min(idx, rounds.length - 1)];

  const clearTimers = () => {
    if (nextTimer.current) window.clearTimeout(nextTimer.current);
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    nextTimer.current = null;
    wrongTimer.current = null;
    msgTimer.current = null;
  };

  const say = useCallback((text: string, ms = 3600) => {
    setMsg(text);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(null), ms);
  }, []);

  useEffect(() => {
    clearTimers();
    setIdx(0);
    setLeft(rounds[0].left);
    setRight(rounds[0].right);
    setLocked(false);
    setWrongPick(null);
    setMsg(null);
    setSeconds(0);
    setResult(null);
    roundWrong.current = 0;
    stats.current = { mistakes: 0, steps: 0, start: Date.now() };
  }, [level, runId, rounds]);

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (done) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [done, level, runId]);

  const finish = useCallback(() => {
    const s = stats.current;
    const ms = Math.max(1000, Date.now() - s.start);
    const stars = s.mistakes === 0 ? 3 : s.mistakes <= 2 ? 2 : 1;
    setResult({ stars, ms, steps: s.steps, mistakes: s.mistakes });
    sfx.win();
    haptic(40);
    onComplete({ levelId: level.id, stars, ms, steps: s.steps });
  }, [level.id, onComplete]);

  const goNext = (fromIdx: number) => {
    if (fromIdx >= rounds.length - 1) {
      finish();
      return;
    }
    const ni = fromIdx + 1;
    setIdx(ni);
    setLeft(rounds[ni].left);
    setRight(rounds[ni].right);
    setLocked(false);
    setWrongPick(null);
    setMsg(null);
    roundWrong.current = 0;
  };

  const successCompare = (pick: ComparePick, l: number, r: number) => {
    setLocked(true);
    setWrongPick(null);
    sfx.snap();
    haptic(12);
    setMsg(
      pick === 'left'
        ? `对啦！左边 ${l} 个，右边 ${r} 个，左边多。`
        : pick === 'right'
          ? `对啦！左边 ${l} 个，右边 ${r} 个，右边多。`
          : `对啦！两边都是 ${l} 个，一样多。`,
    );
    const at = idx;
    nextTimer.current = window.setTimeout(() => goNext(at), 1050);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  };

  const pickCompare = (pick: ComparePick) => {
    if (done || locked) return;
    stats.current.steps += 1;
    const truth: ComparePick = left > right ? 'left' : right > left ? 'right' : 'same';
    if (pick === truth) {
      successCompare(pick, left, right);
      return;
    }
    stats.current.mistakes += 1;
    roundWrong.current += 1;
    setWrongPick(pick);
    sfx.error();
    haptic(20);
    if (roundWrong.current >= 2) {
      say(`提示：左边有 ${left} 个，右边有 ${right} 个，谁多呀？再比一比。`, 4200);
    } else {
      say('再数一数：一个一个对着数，看看哪边有剩下的？');
    }
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    wrongTimer.current = window.setTimeout(() => setWrongPick(null), 520);
  };

  const change = (side: 'left' | 'right', delta: 1 | -1) => {
    if (done || locked) return;
    const cur = side === 'left' ? left : right;
    const next = cur + delta;
    if (next < MIN_COUNT || next > MAX_COUNT) return;
    const nl = side === 'left' ? next : left;
    const nr = side === 'right' ? next : right;
    stats.current.steps += 1;
    setLeft(nl);
    setRight(nr);
    setWrongPick(null);
    sfx.tap();
    haptic(4);
    if (nl === nr) {
      setLocked(true);
      sfx.snap();
      haptic(12);
      setMsg(`平衡啦！两边都是 ${nl} 个。`);
      const at = idx;
      nextTimer.current = window.setTimeout(() => goNext(at), 1100);
    } else {
      setMsg(null);
    }
  };

  const diff = left - right;
  const shift = clamp(diff * 5, -16, 16);
  const angle = -clamp(diff * 2.5, -8, 8);
  const isCompare = round.kind === 'compare';

  const roundLabel =
    level.mode === 'compare' ? '数一数，哪边多' : level.mode === 'equalize' ? '让两边一样多' : '比多少 / 变一样多';

  const pan = (side: 'left' | 'right') => {
    const count = side === 'left' ? left : right;
    const offset = side === 'left' ? shift : -shift;
    const label = side === 'left' ? '左边' : '右边';
    return (
      <div
        className="absolute top-[94px] w-[46%] transition-transform duration-300"
        style={{
          left: side === 'left' ? 0 : undefined,
          right: side === 'right' ? 0 : undefined,
          transform: `translateY(${offset}px)`,
        }}
      >
        <div
          role="group"
          aria-label={`${label}盘子，${count} 个`}
          className="flex h-[78px] flex-wrap content-end items-end justify-center gap-0.5 rounded-[14px] border-2 border-accent/30 bg-accent/10 p-1.5"
        >
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className="emoji text-[22px] leading-none">
              {round.emoji}
            </span>
          ))}
        </div>
        <div className="mx-auto -mt-1 h-2.5 w-[90%] rounded-full bg-accent/80" />
        {round.kind === 'equalize' ? (
          <div className="mt-2 flex items-center justify-center gap-2">
            <button
              type="button"
              aria-label={`${label}减一个`}
              disabled={done || locked || count <= MIN_COUNT}
              onClick={() => change(side, -1)}
              className="pressable flex h-9 w-11 items-center justify-center rounded-[12px] border-2 border-line bg-card text-lg font-semibold leading-none disabled:opacity-40"
            >
              −
            </button>
            <button
              type="button"
              aria-label={`${label}加一个`}
              disabled={done || locked || count >= MAX_COUNT}
              onClick={() => change(side, 1)}
              className="pressable flex h-9 w-11 items-center justify-center rounded-[12px] border-2 border-accent/30 bg-accent/15 text-lg font-semibold leading-none text-accent-ink disabled:opacity-40"
            >
              ＋
            </button>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <GameHeader
        title={level.name}
        badge={diffLabel(level.difficulty)}
        sub={roundLabel}
        onExit={onExit}
        right={
          <>
            <div className="num text-sm font-medium">{formatTime(seconds)}</div>
            <div className="num text-[11px] text-muted-fg">
              第 {Math.min(idx + 1, rounds.length)} / {rounds.length} 题
            </div>
          </>
        }
      />

      <main className="mx-auto flex min-h-0 w-full max-w-[400px] flex-1 flex-col items-center justify-center gap-2 py-1">
        <p className="text-center text-[15px] font-semibold leading-tight">
          {isCompare ? '哪边多？还是一样多？' : '让两边一样多吧！'}
        </p>

        {/* 天平 */}
        <div className="relative h-[246px] w-full max-w-[380px]">
          {/* 横梁 */}
          <div
            className="absolute left-[6%] right-[6%] top-[54px] h-2 origin-center rounded-full bg-[#b45309] transition-transform duration-300"
            style={{ transform: `rotate(${angle}deg)` }}
          />
          {/* 支柱与底座 */}
          <svg
            className="absolute left-1/2 top-[62px] h-[52px] w-[64px] -translate-x-1/2"
            viewBox="0 0 64 52"
            aria-hidden="true"
          >
            <polygon
              points="32,4 60,48 4,48"
              fill="#fcd34d"
              stroke="#b45309"
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </svg>
          <div className="absolute bottom-0 left-1/2 h-2.5 w-[96px] -translate-x-1/2 rounded-full bg-[#b45309]/80" />
          {pan('left')}
          {pan('right')}
        </div>

        {/* 比多少：三选一 */}
        {isCompare ? (
          <div className="flex w-full max-w-[360px] items-center gap-2">
            {(Object.keys(COMPARE_COPY) as ComparePick[]).map((p) => {
              const truth: ComparePick = left > right ? 'left' : right > left ? 'right' : 'same';
              return (
                <Button
                  key={p}
                  variant="soft"
                  size="md"
                  full
                  aria-label={COMPARE_COPY[p]}
                  disabled={done || locked}
                  className={[
                    'border-secondary/25 bg-card px-2 text-[15px] text-fg',
                    wrongPick === p ? 'shake border-danger bg-danger/10' : '',
                    locked && p === truth ? 'border-success bg-success/10 text-success' : '',
                  ].join(' ')}
                  onClick={() => pickCompare(p)}
                >
                  {COMPARE_COPY[p]}
                </Button>
              );
            })}
          </div>
        ) : (
          <span className="text-[12px] text-muted-fg">点 ＋ 加一个，点 − 拿走一个</span>
        )}

        <p
          className={[
            'min-h-[2.3em] max-w-[370px] px-1 text-center text-[12.5px] leading-tight',
            msg ? 'font-medium text-fg' : 'text-muted-fg',
          ].join(' ')}
        >
          {msg ?? level.tip}
        </p>
      </main>

      {result && (
        <WinOverlay
          stars={result.stars}
          title="天平平衡啦！"
          stats={
            <>
              共 <span className="num font-medium text-fg">{rounds.length}</span> 题 · 用时{' '}
              <span className="num font-medium text-fg">{formatTime(Math.round(result.ms / 1000))}</span> ·{' '}
              {result.mistakes === 0 ? '一次都没数错' : `数错 ${result.mistakes} 次`}
            </>
          }
          hasNext={hasNext}
          onNext={onNext}
          onReplay={() => setRunId((n) => n + 1)}
          onExit={onExit}
        />
      )}
    </div>
  );
}
