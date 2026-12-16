import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { GameHeader } from '@ui/GameHeader';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import {
  MOTIF_LABEL,
  PATCH_LEVELS,
  TONE,
  brickDesc,
  correctBrick,
  type BrickRound,
  type PatchRound,
} from './content';
import { BrickTile, SymFigure } from './figures';

interface ResultInfo {
  stars: number;
  ms: number;
  steps: number;
  mistakes: number;
}

export function PatchGame({ levelId, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => PATCH_LEVELS.find((l) => l.id === levelId) ?? PATCH_LEVELS[0],
    [levelId],
  );
  const rounds = level.rounds;

  const [runId, setRunId] = useState(0);
  const [idx, setIdx] = useState(0);
  const [solved, setSolved] = useState(false);
  const [wrongPick, setWrongPick] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<ResultInfo | null>(null);

  const stats = useRef({ mistakes: 0, steps: 0, start: Date.now() });
  const roundWrong = useRef(0);
  const nextTimer = useRef<number | null>(null);
  const wrongTimer = useRef<number | null>(null);
  const msgTimer = useRef<number | null>(null);
  const done = result !== null;

  const round: PatchRound = rounds[Math.min(idx, rounds.length - 1)];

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
    setSolved(false);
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

  const nextRound = (fromIdx: number) => {
    if (fromIdx >= rounds.length - 1) {
      finish();
      return;
    }
    const ni = fromIdx + 1;
    setIdx(ni);
    setSolved(false);
    setWrongPick(null);
    setMsg(null);
    roundWrong.current = 0;
  };

  const computeCorrect = (r: PatchRound, optIndex: number) => {
    if (r.kind === 'half') {
      return r.options[optIndex]?.label === r.answer.label;
    }
    const good = correctBrick(r);
    const opt = r.options[optIndex];
    return Boolean(opt && opt.color === good.color && opt.motif === good.motif);
  };

  const hintFor = (r: PatchRound): string => {
    if (r.kind === 'half') {
      return `提示：${r.answer.label}，右边也要长这样。`;
    }
    const good = correctBrick(r);
    return `提示：这一列是「${TONE[good.color].label}」，这一行是「${MOTIF_LABEL[good.motif]}花纹」，合起来就是它。`;
  };

  const pick = (optIndex: number) => {
    if (done || solved) return;
    stats.current.steps += 1;
    if (computeCorrect(round, optIndex)) {
      setSolved(true);
      setWrongPick(null);
      sfx.snap();
      haptic(12);
      setMsg(round.kind === 'half' ? '拼好啦！左右两边一模一样。' : '补上啦！颜色和花纹都对上了。');
      const at = idx;
      nextTimer.current = window.setTimeout(() => nextRound(at), 1050);
      return;
    }
    stats.current.mistakes += 1;
    roundWrong.current += 1;
    setWrongPick(optIndex);
    sfx.error();
    haptic(20);
    if (roundWrong.current >= 2) {
      say(hintFor(round), 4400);
    } else {
      say(
        round.kind === 'half'
          ? '再看看左边：颜色和花纹都要和左边一模一样哦。'
          : '再仔细看看：这一列都是什么颜色？这一行都是什么花纹？',
      );
    }
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    wrongTimer.current = window.setTimeout(() => setWrongPick(null), 520);
  };

  const renderHalf = (r: Extract<PatchRound, { kind: 'half' }>) => (
    <>
      <div className="clay-sm flex items-center justify-center rounded-[20px] px-4 py-3">
        <div className="flex items-center">
          <div role="img" aria-label={`左半边：${r.answer.label}`} className="flex">
            <SymFigure spec={r.answer} half="left" className="h-[112px] w-[56px]" />
          </div>
          <div className="mx-0.5 h-[116px] w-0 border-l-2 border-dashed border-secondary/40" />
          {solved ? (
            <SymFigure spec={r.answer} half="right" className="pop-in h-[112px] w-[56px]" />
          ) : (
            <div
              aria-label="右半边还空着"
              className="flex h-[112px] w-[56px] items-center justify-center rounded-[14px] border-2 border-dashed border-primary/50 bg-primary-soft text-2xl font-semibold text-primary"
            >
              ?
            </div>
          )}
        </div>
      </div>

      <p
        className={[
          'min-h-[2.3em] max-w-[360px] px-1 text-center text-[12.5px] leading-tight',
          msg ? 'font-medium text-fg' : 'text-muted-fg',
        ].join(' ')}
      >
        {msg ?? level.tip}
      </p>

      <div
        className={[
          'grid w-full gap-2.5',
          r.options.length === 4 ? 'max-w-[290px] grid-cols-2' : 'max-w-[330px] grid-cols-3',
        ].join(' ')}
      >
        {r.options.map((opt, i) => (
          <button
            key={`${i}:${opt.label}`}
            type="button"
            aria-label={`选右边这一半：${opt.label}`}
            disabled={done || solved}
            onClick={() => pick(i)}
            className={[
              'pressable flex h-[100px] items-center justify-center rounded-[16px] border-2 border-line bg-card',
              'disabled:opacity-60',
              wrongPick === i ? 'shake border-danger bg-danger/10' : '',
              solved && opt.label === r.answer.label ? 'border-success bg-success/10' : '',
            ].join(' ')}
          >
            <SymFigure spec={opt} half="right" className="h-[80px] w-[40px]" />
          </button>
        ))}
      </div>
    </>
  );

  const renderBrick = (r: BrickRound) => {
    const good = correctBrick(r);
    return (
      <>
        <div
          className="clay-sm w-full max-w-[282px] rounded-[20px] p-3"
          role="group"
          aria-label={`${r.cols} 列 ${r.rows} 行砖墙`}
        >
          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `repeat(${r.cols}, minmax(0, 1fr))` }}
          >
            {r.cells.map((cell, i) => {
              const c = i % r.cols;
              const row = Math.floor(i / r.cols);
              if (i === r.missing) {
                return solved ? (
                  <div
                    key={i}
                    role="img"
                    aria-label={`补好的砖：第 ${row + 1} 行第 ${c + 1} 列`}
                    className="pop-in aspect-square"
                  >
                    <BrickTile cell={good} className="h-full w-full" />
                  </div>
                ) : (
                  <div
                    key={i}
                    role="img"
                    aria-label={`缺了一块砖：第 ${row + 1} 行第 ${c + 1} 列`}
                    className="flex aspect-square items-center justify-center rounded-[10px] border-2 border-dashed border-primary bg-primary-soft text-xl font-semibold text-primary"
                  >
                    ?
                  </div>
                );
              }
              return (
                <div
                  key={i}
                  role="img"
                  aria-label={`第 ${row + 1} 行第 ${c + 1} 列：${brickDesc(cell)}`}
                  className="aspect-square"
                >
                  <BrickTile cell={cell} className="h-full w-full" />
                </div>
              );
            })}
          </div>
        </div>

        <p
          className={[
            'min-h-[2.3em] max-w-[360px] px-1 text-center text-[12.5px] leading-tight',
            msg ? 'font-medium text-fg' : 'text-muted-fg',
          ].join(' ')}
        >
          {msg ?? level.tip}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {r.options.map((opt, i) => (
            <button
              key={`${i}:${opt.color}:${opt.motif}`}
              type="button"
              aria-label={`选 ${brickDesc(opt)}`}
              disabled={done || solved}
              onClick={() => pick(i)}
              className={[
                'pressable flex h-[62px] w-[62px] items-center justify-center rounded-[14px] border-2 border-line bg-card p-1.5',
                'disabled:opacity-60',
                wrongPick === i ? 'shake border-danger bg-danger/10' : '',
                solved && opt.color === good.color && opt.motif === good.motif
                  ? 'border-success bg-success/10'
                  : '',
              ].join(' ')}
            >
              <BrickTile cell={opt} className="h-full w-full" />
            </button>
          ))}
        </div>
      </>
    );
  };

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <GameHeader
        title={level.name}
        badge={diffLabel(level.difficulty)}
        sub={level.subtitle}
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

      <main className="mx-auto flex min-h-0 w-full max-w-[420px] flex-1 flex-col items-center justify-center gap-2.5 py-1">
        {round.kind === 'half' ? renderHalf(round) : renderBrick(round)}
      </main>

      {result && (
        <WinOverlay
          stars={result.stars}
          title="全部补齐啦！"
          stats={
            <>
              共 <span className="num font-medium text-fg">{rounds.length}</span> 题 · 用时{' '}
              <span className="num font-medium text-fg">{formatTime(Math.round(result.ms / 1000))}</span> ·{' '}
              {result.mistakes === 0 ? '一次都没看错' : `看错 ${result.mistakes} 次`}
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
