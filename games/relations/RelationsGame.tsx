import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { GameHeader } from '@ui/GameHeader';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import { REL_LEVELS, buildRelRounds, type RelRound } from './content';

interface ResultInfo {
  stars: number;
  ms: number;
  steps: number;
  mistakes: number;
}

export function RelationsGame({ levelId, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => REL_LEVELS.find((l) => l.id === levelId) ?? REL_LEVELS[0],
    [levelId],
  );

  const [runId, setRunId] = useState(0);
  const rounds = useMemo(() => buildRelRounds(level, runId), [level, runId]);

  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [matched, setMatched] = useState<number[]>([]);
  const [wrongCards, setWrongCards] = useState<number[]>([]);
  const [wrongPick, setWrongPick] = useState<number | null>(null);
  const [solved, setSolved] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<ResultInfo | null>(null);

  const stats = useRef({ mistakes: 0, steps: 0, start: Date.now() });
  const roundWrong = useRef(0);
  const roundTimer = useRef<number | null>(null);
  const wrongTimer = useRef<number | null>(null);
  const msgTimer = useRef<number | null>(null);
  const done = result !== null;

  const round: RelRound = rounds[Math.min(idx, rounds.length - 1)];

  const clearTimers = () => {
    if (roundTimer.current) window.clearTimeout(roundTimer.current);
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    roundTimer.current = null;
    wrongTimer.current = null;
    msgTimer.current = null;
  };

  const say = useCallback((text: string, ms = 3800) => {
    setMsg(text);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(null), ms);
  }, []);

  useEffect(() => {
    clearTimers();
    setIdx(0);
    setSelected(null);
    setMatched([]);
    setWrongCards([]);
    setWrongPick(null);
    setSolved(false);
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

  const goNext = (fromIdx: number) => {
    if (fromIdx >= rounds.length - 1) {
      finish();
      return;
    }
    const ni = fromIdx + 1;
    setIdx(ni);
    setSelected(null);
    setMatched([]);
    setWrongCards([]);
    setWrongPick(null);
    setSolved(false);
    setMsg(null);
    roundWrong.current = 0;
  };

  const tapPair = (i: number) => {
    if (done || solved || wrongCards.length > 0) return;
    if (round.kind !== 'pair') return;
    const card = round.cards[i];
    if (!card || matched.includes(i)) return;

    if (selected === null) {
      setSelected(i);
      setMsg(`已选「${card.emoji}」，再点一张和它是一对的卡片。`);
      sfx.tap();
      haptic(5);
      return;
    }
    if (selected === i) {
      setSelected(null);
      setMsg(null);
      sfx.tap();
      return;
    }

    stats.current.steps += 1;
    const other = round.cards[selected];
    if (other.pair === card.pair) {
      const nextMatched = [...matched, selected, i];
      setMatched(nextMatched);
      setSelected(null);
      sfx.snap();
      haptic(12);
      setMsg(`「${other.emoji}」和「${card.emoji}」是一对！${card.why}。`);
      if (nextMatched.length >= round.cards.length) {
        setSolved(true);
        const at = idx;
        roundTimer.current = window.setTimeout(() => goNext(at), 1250);
      }
      return;
    }

    stats.current.mistakes += 1;
    roundWrong.current += 1;
    setWrongCards([selected, i]);
    setSelected(null);
    sfx.error();
    haptic(20);
    if (roundWrong.current >= 2) {
      say(`提示：先想想「${other.emoji}」是用来做什么的，它的好朋友会和它一起出现。`, 4200);
    } else {
      say(`它们好像不是一对哦，再想想：「${other.emoji}」需要什么？`);
    }
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    wrongTimer.current = window.setTimeout(() => setWrongCards([]), 560);
  };

  const tapOdd = (i: number) => {
    if (done || solved || round.kind !== 'odd' || wrongPick !== null) return;
    const emoji = round.options[i];
    if (!emoji) return;
    stats.current.steps += 1;
    if (emoji === round.answer) {
      setSolved(true);
      setWrongPick(null);
      sfx.snap();
      haptic(12);
      setMsg(`对啦！${round.reason}。`);
      const at = idx;
      roundTimer.current = window.setTimeout(() => goNext(at), 1300);
      return;
    }
    stats.current.mistakes += 1;
    roundWrong.current += 1;
    setWrongPick(i);
    sfx.error();
    haptic(20);
    if (roundWrong.current >= 2) {
      say(`提示：其他三个都是「${round.group}」，只有它不是。`, 4200);
    } else {
      say('再看看：其他三个都有一个共同的名字，它没有哦。');
    }
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    wrongTimer.current = window.setTimeout(() => setWrongPick(null), 540);
  };

  const prompt =
    round.kind === 'pair' ? '点两张是一对的图卡，把它们配成一对' : '哪个不是一伙的？把它找出来';

  const sub =
    level.mode === 'pair' ? '谁和谁是一对？' : level.mode === 'odd' ? '哪个不是一伙的？' : '配对 + 找不同类';

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <GameHeader
        title={level.name}
        badge={diffLabel(level.difficulty)}
        sub={sub}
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

      <main className="mx-auto flex min-h-0 w-full max-w-[400px] flex-1 flex-col items-center justify-center gap-3 py-1">
        <p className="text-center text-[15px] font-semibold leading-tight">{prompt}</p>

        {round.kind === 'pair' ? (
          <div
            className={[
              'grid w-full gap-2.5',
              round.cards.length <= 6 ? 'max-w-[330px] grid-cols-3' : 'max-w-[370px] grid-cols-4',
            ].join(' ')}
          >
            {round.cards.map((c, i) => {
              const isMatched = matched.includes(i);
              const isSelected = selected === i;
              const isWrong = wrongCards.includes(i);
              return (
                <button
                  key={`${i}:${c.emoji}`}
                  type="button"
                  aria-label={`图卡 ${c.emoji}${isMatched ? '，已配对' : isSelected ? '，已选中' : ''}`}
                  aria-pressed={isSelected}
                  disabled={isMatched || solved || done}
                  onClick={() => tapPair(i)}
                  className={[
                    'relative flex items-center justify-center rounded-[18px] border-2 pressable disabled:cursor-default',
                    round.cards.length <= 6 ? 'h-[92px]' : 'h-[80px]',
                    isMatched
                      ? 'border-success bg-success/10'
                      : isSelected
                        ? 'border-primary bg-primary-soft'
                        : 'border-line bg-card',
                    isWrong ? 'shake border-danger bg-danger/10' : '',
                    isMatched ? 'opacity-85' : '',
                  ].join(' ')}
                  style={{
                    boxShadow: isMatched || solved ? 'none' : 'var(--shadow-clay-sm)',
                    transform: isSelected ? 'translateY(-3px)' : undefined,
                  }}
                >
                  <span
                    className={[
                      'emoji leading-none',
                      round.cards.length <= 6 ? 'text-[46px]' : 'text-[38px]',
                    ].join(' ')}
                  >
                    {c.emoji}
                  </span>
                  {isMatched ? (
                    <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-success text-[10px] font-bold leading-none text-white">
                      ✓
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid w-full max-w-[340px] grid-cols-2 gap-3">
            {round.options.map((emoji, i) => {
              const isWrong = wrongPick === i;
              const isRight = solved && emoji === round.answer;
              return (
                <button
                  key={`${i}:${emoji}`}
                  type="button"
                  aria-label={`图卡 ${emoji}`}
                  disabled={solved || done}
                  onClick={() => tapOdd(i)}
                  className={[
                    'flex h-[96px] items-center justify-center rounded-[18px] border-2 pressable disabled:cursor-default',
                    isRight
                      ? 'border-success bg-success/10'
                      : isWrong
                        ? 'shake border-danger bg-danger/10'
                        : 'border-line bg-card',
                  ].join(' ')}
                  style={{ boxShadow: solved ? 'none' : 'var(--shadow-clay-sm)' }}
                >
                  <span className="emoji text-[48px] leading-none">{emoji}</span>
                </button>
              );
            })}
          </div>
        )}

        <p
          className={[
            'min-h-[2.6em] max-w-[360px] px-1 text-center text-[12.5px] leading-tight',
            msg ? 'font-medium text-fg' : 'text-muted-fg',
          ].join(' ')}
        >
          {msg ?? level.tip}
        </p>
      </main>

      {result && (
        <WinOverlay
          stars={result.stars}
          title={
            level.mode === 'pair'
              ? '全部配对成功！'
              : level.mode === 'odd'
                ? '分类小达人！'
                : '全部完成啦！'
          }
          stats={
            <>
              共 <span className="num font-medium text-fg">{rounds.length}</span> 题 · 用时{' '}
              <span className="num font-medium text-fg">{formatTime(Math.round(result.ms / 1000))}</span> ·{' '}
              {result.mistakes === 0 ? '一次都没选错' : `选错 ${result.mistakes} 次`}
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
