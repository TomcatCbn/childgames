import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { Button } from '@ui/Button';
import { GameHeader } from '@ui/GameHeader';
import { IconPlay } from '@ui/icons';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import { WHISPER_LEVELS, buildWhisperRounds } from './content';

type Phase = 'ready' | 'show' | 'recall' | 'between';

interface ResultInfo {
  stars: number;
  ms: number;
  steps: number;
  mistakes: number;
}

export function WhisperGame({ levelId, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => WHISPER_LEVELS.find((l) => l.id === levelId) ?? WHISPER_LEVELS[0],
    [levelId],
  );

  const [runId, setRunId] = useState(0);
  const rounds = useMemo(() => buildWhisperRounds(level, runId), [level, runId]);

  const [roundIdx, setRoundIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('ready');
  const [showAt, setShowAt] = useState(0);
  const [filled, setFilled] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<ResultInfo | null>(null);

  const stats = useRef({ mistakes: 0, start: Date.now() });
  const betweenTimer = useRef<number | null>(null);
  const wrongTimer = useRef<number | null>(null);
  const done = result !== null;

  const clearTimers = () => {
    if (betweenTimer.current) window.clearTimeout(betweenTimer.current);
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    betweenTimer.current = null;
    wrongTimer.current = null;
  };

  useEffect(() => {
    clearTimers();
    setRoundIdx(0);
    setPhase('ready');
    setShowAt(0);
    setFilled([]);
    setWrong(null);
    setMsg(null);
    setSeconds(0);
    setResult(null);
    stats.current = { mistakes: 0, start: Date.now() };
  }, [rounds]);

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (done) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [done, rounds]);

  /** 亮屏阶段：一起看就整排倒计时；一个传一个就逐个点亮 */
  useEffect(() => {
    if (phase !== 'show') return;
    const r = rounds[roundIdx];
    if (level.reveal === 'together') {
      const t = window.setTimeout(() => setPhase('recall'), level.showMs);
      return () => window.clearTimeout(t);
    }
    setShowAt(0);
    let i = 0;
    let timer = 0;
    const step = () => {
      i += 1;
      if (i < r.seq.length) {
        setShowAt(i);
        timer = window.setTimeout(step, level.itemMs);
      } else {
        setPhase('recall');
      }
    };
    timer = window.setTimeout(step, level.itemMs);
    return () => window.clearTimeout(timer);
  }, [phase, roundIdx, rounds, level.reveal, level.showMs, level.itemMs]);

  const finish = useCallback(() => {
    const s = stats.current;
    const ms = Math.max(1000, Date.now() - s.start);
    const stars = s.mistakes === 0 ? 3 : s.mistakes <= 2 ? 2 : 1;
    const steps = level.len * level.rounds + s.mistakes;
    setResult({ stars, ms, steps, mistakes: s.mistakes });
    sfx.win();
    haptic(40);
    onComplete({ levelId: level.id, stars, ms, steps });
  }, [level.id, level.len, level.rounds, onComplete]);

  const startRound = () => {
    if (phase !== 'ready' || done) return;
    setFilled([]);
    setWrong(null);
    setMsg(null);
    setShowAt(0);
    setPhase('show');
    sfx.tap();
  };

  const tap = (emoji: string) => {
    if (phase !== 'recall') return;
    const r = rounds[roundIdx];
    if (filled.includes(emoji)) return;
    if (emoji === r.seq[filled.length]) {
      const nf = [...filled, emoji];
      setFilled(nf);
      setMsg(null);
      setWrong(null);
      sfx.pick();
      haptic(6);
      if (nf.length === r.seq.length) {
        setPhase('between');
        sfx.snap();
        haptic(14);
        const last = roundIdx === rounds.length - 1;
        betweenTimer.current = window.setTimeout(() => {
          if (last) {
            finish();
          } else {
            setRoundIdx(roundIdx + 1);
            setPhase('ready');
            setFilled([]);
            setShowAt(0);
            setMsg(null);
          }
        }, 950);
      }
      return;
    }
    stats.current.mistakes += 1;
    setWrong(emoji);
    sfx.error();
    haptic(20);
    setMsg('顺序不对哦，再想想：悄悄话最开始说的是哪一个？');
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    wrongTimer.current = window.setTimeout(() => setWrong(null), 480);
  };

  const r = rounds[roundIdx];
  const lastRound = roundIdx === rounds.length - 1;
  const isTogether = level.reveal === 'together';

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <GameHeader
        title={level.name}
        badge={diffLabel(level.difficulty)}
        sub={`${isTogether ? '一起看' : '一个传一个'} · 记住顺序，原样传下去`}
        onExit={onExit}
        right={
          <>
            <div className="num text-sm font-medium">{formatTime(seconds)}</div>
            <div className="num text-[11px] text-muted-fg">
              第 {Math.min(roundIdx + 1, rounds.length)} / {rounds.length} 句
            </div>
          </>
        }
      />

      <main className="mx-auto flex min-h-0 w-full max-w-[400px] flex-1 flex-col items-center justify-center gap-3 py-2">
        {phase === 'ready' && (
          <div className="clay flex w-full flex-col items-center gap-3 p-5 text-center">
            <div className="flex items-center gap-2">
              <span className="emoji text-4xl">🐰</span>
              <span className="text-xs text-muted-fg">悄悄告诉</span>
              <span className="emoji text-4xl">🐻</span>
            </div>
            <h2 className="text-xl font-semibold">
              第 {roundIdx + 1} / {rounds.length} 句悄悄话
            </h2>
            <p className="text-sm leading-relaxed text-muted-fg">
              {isTogether
                ? `记住 ${level.len} 个图案和它们的顺序`
                : `${level.len} 个图案会一个一个传过来，记住顺序`}
            </p>
            <Button size="lg" full onClick={startRound} icon={<IconPlay size={20} />}>
              开始听悄悄话
            </Button>
          </div>
        )}

        {phase === 'show' && isTogether && (
          <div className="clay flex w-full flex-col items-center gap-4 p-5">
            <p className="text-sm text-muted-fg">记住它们，马上要你来传啦</p>
            <div className="flex flex-wrap justify-center gap-2">
              {r.seq.map((e, i) => (
                <span
                  key={`${e}-${i}`}
                  className="emoji pop-in flex h-[68px] w-[68px] items-center justify-center rounded-[18px] border-2 border-line bg-card text-[44px]"
                >
                  {e}
                </span>
              ))}
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-line">
              <div
                className="h-full w-full origin-left rounded-full bg-primary"
                style={{ animation: `shrink-x ${level.showMs}ms linear forwards` }}
              />
            </div>
          </div>
        )}

        {phase === 'show' && !isTogether && (
          <div className="clay flex w-full flex-col items-center gap-4 p-6">
            <p className="num text-sm text-muted-fg">
              第 {showAt + 1} / {r.seq.length} 个
            </p>
            <span
              key={showAt}
              className="emoji pop-in flex h-32 w-32 items-center justify-center rounded-[28px] border-2 border-line bg-card text-[84px]"
            >
              {r.seq[showAt]}
            </span>
            <div className="flex gap-1.5">
              {r.seq.map((_, i) => (
                <span
                  key={i}
                  className={`h-2.5 w-2.5 rounded-full ${i <= showAt ? 'bg-primary' : 'bg-line'}`}
                />
              ))}
            </div>
          </div>
        )}

        {(phase === 'recall' || phase === 'between') && (
          <>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {r.seq.map((_, i) => {
                const got = filled[i];
                const next = i === filled.length;
                return (
                  <span
                    key={i}
                    className={[
                      'emoji flex h-12 w-12 items-center justify-center rounded-[14px] border-2 text-[30px]',
                      got
                        ? 'pop-in border-success bg-success/10'
                        : next
                          ? 'border-primary bg-primary-soft'
                          : 'border-line bg-card/70',
                    ].join(' ')}
                  >
                    {got ?? (next ? <span className="text-base font-semibold text-primary">?</span> : '')}
                  </span>
                );
              })}
            </div>
            <p className="text-[12.5px] text-muted-fg">
              {phase === 'between' ? '传过去啦！' : '按顺序点出刚才的悄悄话'}
            </p>
            <div className="grid w-full grid-cols-4 gap-2 px-1">
              {r.palette.map((e) => {
                const used = filled.includes(e);
                const bad = wrong === e;
                return (
                  <button
                    key={e}
                    type="button"
                    onClick={() => tap(e)}
                    disabled={used || phase === 'between'}
                    aria-label={`图案 ${e}${used ? '，已选' : ''}`}
                    className={[
                      'emoji flex h-16 items-center justify-center rounded-[16px] border-2 bg-card text-[38px] pressable disabled:opacity-35',
                      bad ? 'shake border-danger bg-danger/10' : used ? 'border-line bg-muted' : 'border-line',
                    ].join(' ')}
                    style={{ boxShadow: 'var(--shadow-clay-sm)' }}
                  >
                    {e}
                  </button>
                );
              })}
            </div>
            <p
              className={[
                'min-h-[2.3em] max-w-[360px] px-1 text-center text-[12.5px] leading-tight',
                msg ? 'font-medium text-fg' : 'text-muted-fg',
              ].join(' ')}
            >
              {msg ?? level.tip}
            </p>
          </>
        )}
      </main>

      {result && (
        <WinOverlay
          stars={result.stars}
          title="悄悄话一字不差传到啦！"
          stats={
            <>
              传了 <span className="num font-medium text-fg">{rounds.length}</span> 句 · 用时{' '}
              <span className="num font-medium text-fg">{formatTime(Math.round(result.ms / 1000))}</span> ·{' '}
              {result.mistakes === 0 ? '一次都没点错' : `点错 ${result.mistakes} 次`}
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
