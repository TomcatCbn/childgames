import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { Button } from '@ui/Button';
import { GameHeader } from '@ui/GameHeader';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import { HUDDLE_LEVELS, makeChars, type HugChar } from './content';
import { ShapeChar } from './chars';

interface ResultInfo {
  stars: number;
  ms: number;
  steps: number;
  mistakes: number;
}

export function HuddleGame({ levelId, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => HUDDLE_LEVELS.find((l) => l.id === levelId) ?? HUDDLE_LEVELS[0],
    [levelId],
  );

  const [runId, setRunId] = useState(0);
  const [roundIdx, setRoundIdx] = useState(0);
  const round = level.rounds[roundIdx];

  const [pool, setPool] = useState<HugChar[]>(() => makeChars(level.id, 0, level.rounds[0].count));
  const [selected, setSelected] = useState<number[]>([]);
  const [groups, setGroups] = useState<number[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<ResultInfo | null>(null);

  const stats = useRef({ mistakes: 0, steps: 0, start: Date.now() });
  const nextTimer = useRef<number | null>(null);
  const badTimer = useRef<number | null>(null);
  const msgTimer = useRef<number | null>(null);
  const done = result !== null;

  const clearTimers = () => {
    if (nextTimer.current) window.clearTimeout(nextTimer.current);
    if (badTimer.current) window.clearTimeout(badTimer.current);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    nextTimer.current = null;
    badTimer.current = null;
    msgTimer.current = null;
  };

  const say = useCallback((text: string, ms = 3000) => {
    setMsg(text);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(null), ms);
  }, []);

  useEffect(() => {
    clearTimers();
    setRoundIdx(0);
    setPool(makeChars(level.id, 0, level.rounds[0].count));
    setSelected([]);
    setGroups([]);
    setMsg(null);
    setBad(false);
    setSeconds(0);
    setResult(null);
    stats.current = { mistakes: 0, steps: 0, start: Date.now() };
  }, [level, runId]);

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

  const toggle = (id: number) => {
    if (done || pool.length === 0) return;
    if (selected.includes(id)) {
      setSelected(selected.filter((s) => s !== id));
      setMsg(null);
      sfx.tap();
      haptic(5);
      return;
    }
    if (selected.length >= round.size) {
      say(`已经选够 ${round.size} 个啦，按「抱一团」吧`);
      sfx.tap();
      return;
    }
    setSelected([...selected, id]);
    setMsg(null);
    sfx.tap();
    haptic(5);
  };

  const hug = () => {
    if (done) return;
    if (pool.length === 0) return;
    if (selected.length === 0) {
      say(`先点 ${round.size} 个图形宝宝，再按「抱一团」`);
      return;
    }
    if (selected.length !== round.size) {
      stats.current.mistakes += 1;
      setBad(true);
      sfx.error();
      haptic(20);
      const diff = round.size - selected.length;
      say(
        diff > 0
          ? `要 ${round.size} 个抱一团哦，还差 ${diff} 个，再点一点`
          : `要 ${round.size} 个抱一团哦，多了 ${-diff} 个，点一下已选的宝宝可以取消`,
      );
      if (badTimer.current) window.clearTimeout(badTimer.current);
      badTimer.current = window.setTimeout(() => setBad(false), 460);
      return;
    }

    const nextPool = pool.filter((c) => !selected.includes(c.id));
    stats.current.steps += 1;
    setGroups((g) => [...g, round.size]);
    setPool(nextPool);
    setSelected([]);
    sfx.snap();
    haptic(12);

    if (nextPool.length === 0) {
      if (roundIdx >= level.rounds.length - 1) {
        finish();
        return;
      }
      setMsg(`第 ${roundIdx + 1} 轮抱完啦！`);
      nextTimer.current = window.setTimeout(() => {
        const ni = roundIdx + 1;
        setRoundIdx(ni);
        setPool(makeChars(level.id, ni, level.rounds[ni].count));
        setSelected([]);
        setGroups([]);
        setMsg(null);
      }, 1000);
      return;
    }
    setMsg(`抱好一团啦！还剩 ${nextPool.length} 个宝宝`);
  };

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <GameHeader
        title={level.name}
        badge={diffLabel(level.difficulty)}
        sub="听口令，按数抱团"
        onExit={onExit}
        right={
          <>
            <div className="num text-sm font-medium">{formatTime(seconds)}</div>
            <div className="num text-[11px] text-muted-fg">
              第 {Math.min(roundIdx + 1, level.rounds.length)} / {level.rounds.length} 轮
            </div>
          </>
        }
      />

      <main className="mx-auto flex min-h-0 w-full max-w-[420px] flex-1 flex-col items-center justify-center gap-2.5 py-2">
        <div className="flex w-full items-center justify-center gap-2.5 rounded-[18px] border-2 border-accent/40 bg-accent/15 px-4 py-2.5">
          <span className="rounded-full bg-card px-2 py-0.5 text-[11px] font-medium text-muted-fg">
            口令
          </span>
          <span className="text-[26px] font-semibold leading-none tracking-wide">
            {round.size} 个抱一团！
          </span>
        </div>

        <div className="flex min-h-[156px] w-full flex-wrap items-center justify-center gap-2 rounded-[18px] border-2 border-line bg-muted/60 p-2.5">
          {pool.length === 0 ? (
            <span className="text-sm text-muted-fg">{done ? '全部抱好啦！' : '这一轮都抱好啦'}</span>
          ) : (
            pool.map((c) => {
              const order = selected.indexOf(c.id);
              const sel = order >= 0;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => toggle(c.id)}
                  aria-label={`图形宝宝 ${c.id + 1}${sel ? `，第 ${order + 1} 个选中` : ''}`}
                  aria-pressed={sel}
                  className={[
                    'relative flex h-[70px] w-[70px] items-center justify-center rounded-[18px] border-2 pressable',
                    sel ? 'border-primary bg-primary-soft' : 'border-line bg-card',
                  ].join(' ')}
                  style={{
                    boxShadow: 'var(--shadow-clay-sm)',
                    transform: sel ? 'translateY(-3px)' : undefined,
                  }}
                >
                  <ShapeChar shape={c.shape} color={c.color} className="h-[54px] w-[54px]" />
                  {sel && (
                    <span className="num absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-white">
                      {order + 1}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex min-h-[40px] w-full flex-wrap items-center justify-center gap-2">
          {groups.length === 0 ? (
            <span className="text-[12px] text-muted-fg">抱好的团会出现在这里</span>
          ) : (
            groups.map((g, i) => (
              <span
                key={i}
                className="pop-in flex items-center gap-1 rounded-full border-2 border-success/40 bg-success/10 px-3 py-1 text-[13px] font-medium text-success"
              >
                第 {i + 1} 团 · <span className="num">{g}</span> 个
              </span>
            ))
          )}
        </div>

        <p
          className={[
            'min-h-[2.3em] max-w-[380px] px-1 text-center text-[12.5px] leading-tight',
            msg ? 'font-medium text-fg' : 'text-muted-fg',
          ].join(' ')}
        >
          {msg ?? level.tip}
        </p>

        <Button
          size="lg"
          className={['max-w-[320px]', bad ? 'shake' : ''].join(' ')}
          onClick={hug}
        >
          抱一团！
          <span className="text-sm font-normal opacity-85">
            （已选 <span className="num">{selected.length}</span> / {round.size}）
          </span>
        </Button>
      </main>

      {result && (
        <WinOverlay
          stars={result.stars}
          title="全部抱成一团啦！"
          stats={
            <>
              一共 <span className="num font-medium text-fg">{level.rounds.length}</span> 轮 · 用时{' '}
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
