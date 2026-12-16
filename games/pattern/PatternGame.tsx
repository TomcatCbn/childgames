import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { Button } from '@ui/Button';
import { GameHeader } from '@ui/GameHeader';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import { PATTERN_LEVELS, buildPatternRounds, optionLabel } from './content';

interface ResultInfo {
  stars: number;
  ms: number;
  steps: number;
  mistakes: number;
}

export function PatternGame({ levelId, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => PATTERN_LEVELS.find((l) => l.id === levelId) ?? PATTERN_LEVELS[0],
    [levelId],
  );

  const [runId, setRunId] = useState(0);
  const rounds = useMemo(() => buildPatternRounds(level, runId), [level, runId]);

  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<string[] | null>(null);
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

  const round = rounds[Math.min(idx, rounds.length - 1)];

  const clearTimers = () => {
    if (nextTimer.current) window.clearTimeout(nextTimer.current);
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    nextTimer.current = null;
    wrongTimer.current = null;
    msgTimer.current = null;
  };

  const say = useCallback((text: string, ms = 3200) => {
    setMsg(text);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(null), ms);
  }, []);

  useEffect(() => {
    clearTimers();
    setIdx(0);
    setPicked(null);
    setWrongPick(null);
    setMsg(null);
    setSeconds(0);
    setResult(null);
    roundWrong.current = 0;
    stats.current = { mistakes: 0, steps: 0, start: Date.now() };
  }, [rounds]);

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

  const choose = (car: string[], optIndex: number) => {
    if (done || picked) return;
    const correct = car.join('') === round.answer.join('');
    stats.current.steps += 1;
    if (!correct) {
      stats.current.mistakes += 1;
      roundWrong.current += 1;
      setWrongPick(optIndex);
      sfx.error();
      haptic(20);
      const first = round.cars[0]?.join('') ?? '';
      const second = round.cars[1]?.join('') ?? '';
      if (roundWrong.current >= 2) {
        say(
          round.kind === 'count'
            ? '提示：每一节车厢都比前一节多 1 个，数一数现在有几个啦？'
            : `提示：前面是「${first}、${second}」在轮流出现，接着往下数一数。`,
          4200,
        );
      } else {
        say('再看看车厢是怎么排的：后面的车厢会跟着前面的顺序重复哦。');
      }
      if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
      wrongTimer.current = window.setTimeout(() => setWrongPick(null), 520);
      return;
    }

    setPicked(car);
    setWrongPick(null);
    setMsg(null);
    sfx.snap();
    haptic(12);
    nextTimer.current = window.setTimeout(() => {
      if (idx >= rounds.length - 1) {
        finish();
        return;
      }
      setIdx(idx + 1);
      setPicked(null);
      roundWrong.current = 0;
      setMsg(null);
    }, 950);
  };

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <GameHeader
        title={level.name}
        badge={diffLabel(level.difficulty)}
        sub="看规律，选出下一节车厢"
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

      <main className="mx-auto flex min-h-0 w-full max-w-[440px] flex-1 flex-col items-center justify-center gap-4 py-2">
        {/* 小火车 */}
        <div className="clay-sm flex w-full items-center gap-1.5 overflow-x-auto px-3 py-4">
          <span aria-hidden="true" className="emoji shrink-0 text-3xl leading-none">
            🚂
          </span>
          <div role="list" aria-label="小火车车厢" className="flex items-center gap-1.5">
            {round.cars.map((car, i) => (
              <div
                key={i}
                role="listitem"
                aria-label={`第 ${i + 1} 节车厢`}
                className={[
                  'flex h-14 min-w-[44px] shrink-0 items-center justify-center rounded-[12px] border-2 px-1.5',
                  car.length > 2 ? 'text-lg' : 'text-2xl',
                  'border-secondary/25 bg-secondary-soft leading-none',
                ].join(' ')}
              >
                <span className="emoji leading-none">{car.join('')}</span>
              </div>
            ))}
            <div
              role="listitem"
              aria-label="缺了的一节车厢"
              className={[
                'flex h-14 min-w-[44px] shrink-0 items-center justify-center rounded-[12px] border-2 border-dashed px-1.5',
                picked ? 'pop-in border-success bg-success/10' : 'border-primary bg-primary-soft',
                picked && picked.length > 2 ? 'text-lg' : 'text-2xl',
              ].join(' ')}
            >
              {picked ? (
                <span className="emoji leading-none">{picked.join('')}</span>
              ) : (
                <span className="font-semibold text-primary">?</span>
              )}
            </div>
          </div>
        </div>

        <p
          className={[
            'min-h-[2.4em] max-w-[380px] px-1 text-center text-[13px] leading-tight',
            msg ? 'font-medium text-fg' : 'text-muted-fg',
          ].join(' ')}
        >
          {msg ?? level.tip}
        </p>

        {/* 选项：下一节车厢 */}
        <div
          className={[
            'flex w-full flex-wrap items-center justify-center gap-2.5',
            round.options.length === 4 ? 'max-w-[360px]' : 'max-w-[420px]',
          ].join(' ')}
        >
          {round.options.map((car, i) => {
            const label = optionLabel(car);
            return (
              <Button
                key={`${i}:${car.join('')}`}
                variant="soft"
                size="md"
                disabled={done || picked !== null}
                aria-label={`选 ${label} 当下一节车厢`}
                className={[
                  'min-w-[84px] border-secondary/25 bg-card text-fg',
                  wrongPick === i ? 'shake border-danger bg-danger/10' : '',
                  picked && car.join('') === round.answer.join('') ? 'border-success bg-success/10' : '',
                ].join(' ')}
                onClick={() => choose(car, i)}
              >
                <span className={car.length > 2 ? 'emoji text-xl leading-none' : 'emoji text-3xl leading-none'}>
                  {car.join('')}
                </span>
              </Button>
            );
          })}
        </div>
      </main>

      {result && (
        <WinOverlay
          stars={result.stars}
          title="小火车出发啦！"
          stats={
            <>
              共 <span className="num font-medium text-fg">{rounds.length}</span> 题 · 用时{' '}
              <span className="num font-medium text-fg">{formatTime(Math.round(result.ms / 1000))}</span> ·{' '}
              {result.mistakes === 0 ? '一次都没选错' : `选错 ${result.mistakes} 次`}
            </>
          }
          hasNext={hasNext}
          nextLabel="下一关"
          replayLabel="再玩一次"
          onNext={onNext}
          onReplay={() => setRunId((n) => n + 1)}
          onExit={onExit}
        />
      )}
    </div>
  );
}
