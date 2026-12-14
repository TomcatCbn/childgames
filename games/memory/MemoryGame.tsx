import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { GameHeader } from '@ui/GameHeader';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import { MEMORY_LEVELS, buildDeck, starsForMoves } from './content';

interface ResultInfo {
  stars: number;
  ms: number;
  steps: number;
  title: string;
  detail: string;
}

export function MemoryGame({ levelId, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => MEMORY_LEVELS.find((l) => l.id === levelId) ?? MEMORY_LEVELS[0],
    [levelId],
  );

  const [runId, setRunId] = useState(0);
  const deck = useMemo(() => buildDeck(level, runId), [level, runId]);

  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);
  const [players, setPlayers] = useState<1 | 2>(1);
  const [turn, setTurn] = useState(0);
  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [seconds, setSeconds] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ResultInfo | null>(null);

  const startRef = useRef(Date.now());
  const actionTimer = useRef<number | null>(null);
  const msgTimer = useRef<number | null>(null);
  const done = result !== null;

  const say = useCallback((text: string, ms = 2400) => {
    setMsg(text);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(null), ms);
  }, []);

  const clearTimers = () => {
    if (actionTimer.current) window.clearTimeout(actionTimer.current);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    actionTimer.current = null;
    msgTimer.current = null;
  };

  useEffect(() => {
    clearTimers();
    setFlipped([]);
    setMatched([]);
    setMoves(0);
    setLocked(false);
    setTurn(0);
    setScores([0, 0]);
    setSeconds(0);
    setMsg(null);
    setResult(null);
    startRef.current = Date.now();
  }, [deck]);

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (done) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [done, deck]);

  const finish = useCallback(
    (finalMoves: number, finalScores: [number, number]) => {
      const ms = Math.max(1000, Date.now() - startRef.current);
      const stars = starsForMoves(level.pairs, finalMoves);
      const timeText = formatTime(Math.round(ms / 1000));
      let title = '全都配对啦！';
      let detail: string;
      if (players === 2) {
        if (finalScores[0] === finalScores[1]) {
          title = '平局，握个手！';
        } else {
          title = `玩家 ${finalScores[0] > finalScores[1] ? 1 : 2} 获胜！`;
        }
        detail = `玩家 1 找到 ${finalScores[0]} 对 · 玩家 2 找到 ${finalScores[1]} 对 · 用时 ${timeText}`;
      } else {
        detail = `翻了 ${finalMoves} 次 · 用时 ${timeText}`;
      }
      setResult({ stars, ms, steps: finalMoves, title, detail });
      sfx.win();
      haptic(40);
      onComplete({ levelId: level.id, stars, ms, steps: finalMoves });
    },
    [level.id, level.pairs, onComplete, players],
  );

  const flip = useCallback(
    (i: number) => {
      if (done || locked) return;
      if (matched.includes(i) || flipped.includes(i)) return;
      sfx.tap();
      haptic(6);

      if (flipped.length === 0) {
        setFlipped([i]);
        return;
      }

      const first = flipped[0];
      const second = i;
      const nextMoves = moves + 1;
      setFlipped([first, second]);
      setMoves(nextMoves);
      setLocked(true);
      setMsg(null);

      const face = deck[first].face;
      const isMatch = face === deck[second].face;

      if (isMatch) {
        actionTimer.current = window.setTimeout(() => {
          const nextMatched = [...matched, first, second];
          const nextScores: [number, number] =
            players === 2
              ? turn === 0
                ? [scores[0] + 1, scores[1]]
                : [scores[0], scores[1] + 1]
              : scores;
          setMatched(nextMatched);
          setFlipped([]);
          setLocked(false);
          setScores(nextScores);
          sfx.snap();
          haptic(10);
          if (nextMatched.length === deck.length) {
            finish(nextMoves, nextScores);
          } else {
            say(
              players === 2
                ? `玩家 ${turn + 1} 翻到一对「${face}」，继续翻！`
                : `翻到一对「${face}」啦，用它说一句话吧`,
            );
          }
        }, 460);
      } else {
        actionTimer.current = window.setTimeout(() => {
          setFlipped([]);
          setLocked(false);
          if (players === 2) setTurn((t) => (t === 0 ? 1 : 0));
        }, 980);
      }
    },
    [deck, done, finish, flipped, locked, matched, moves, players, say, scores, turn],
  );

  const changePlayers = (v: 1 | 2) => {
    if (v === players) return;
    setPlayers(v);
    setRunId((n) => n + 1);
  };

  const chipCls = (p: number) => {
    const active = players === 2 && turn === p && !done;
    if (!active) return 'border-line bg-card text-muted-fg';
    return p === 0
      ? 'border-primary bg-primary-soft text-primary'
      : 'border-secondary bg-secondary-soft text-secondary';
  };

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <GameHeader
        title={level.name}
        badge={diffLabel(level.difficulty)}
        sub={`${level.pairs} 对图卡 · 一次翻两张，一样的收走`}
        onExit={onExit}
        right={
          <>
            <div className="num text-sm font-medium">{formatTime(seconds)}</div>
            <div className="num text-[11px] text-muted-fg">翻了 {moves} 次</div>
          </>
        }
      />

      <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
        <div
          className="inline-flex rounded-full border-2 border-line bg-card p-0.5"
          role="group"
          aria-label="游戏人数"
        >
          {([1, 2] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => changePlayers(v)}
              aria-pressed={players === v}
              className={[
                'rounded-full px-3.5 py-1 text-xs font-medium transition-colors',
                players === v ? 'bg-primary text-primary-ink' : 'text-muted-fg',
              ].join(' ')}
            >
              {v} 人
            </button>
          ))}
        </div>
        {players === 2 && (
          <>
            <span className={`rounded-full border-2 px-3 py-1 text-xs font-medium ${chipCls(0)}`}>
              玩家 1 · {scores[0]} 对
            </span>
            <span className={`rounded-full border-2 px-3 py-1 text-xs font-medium ${chipCls(1)}`}>
              玩家 2 · {scores[1]} 对
            </span>
          </>
        )}
      </div>

      <main className="flex min-h-0 flex-1 items-center justify-center py-2">
        <div
          className="grid gap-1.5 sm:gap-2"
          style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', width: 'min(92vw, 400px)' }}
        >
          {deck.map((c, i) => {
            const isMatched = matched.includes(i);
            const open = flipped.includes(i) || isMatched;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => flip(i)}
                disabled={isMatched || done}
                aria-label={open ? `翻开的图卡：${c.face}${isMatched ? '，已配对' : ''}` : '还没翻开的图卡'}
                className={[
                  'relative flex aspect-square items-center justify-center rounded-[16px] border-2 transition-colors pressable',
                  open ? 'border-line bg-card' : 'border-secondary/30 bg-secondary',
                  isMatched ? 'opacity-50' : '',
                ].join(' ')}
                style={{ boxShadow: 'var(--shadow-clay-sm)' }}
              >
                {open ? (
                  <span className={`emoji text-4xl ${isMatched ? '' : 'pop-in'}`}>{c.face}</span>
                ) : (
                  <span className="text-2xl font-bold text-white/75" aria-hidden="true">
                    ?
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </main>

      <p
        className={[
          'min-h-[1.4em] px-2 pb-1 pt-1 text-center text-[12.5px] leading-tight',
          msg ? 'font-medium text-fg' : 'text-muted-fg',
        ].join(' ')}
      >
        {msg ?? (players === 2 ? `轮到玩家 ${turn + 1} 翻牌 · 翻中一对可以继续翻` : level.tip)}
      </p>

      {result && (
        <WinOverlay
          stars={result.stars}
          title={result.title}
          stats={result.detail}
          hasNext={hasNext}
          onNext={onNext}
          onReplay={() => setRunId((n) => n + 1)}
          onExit={onExit}
        />
      )}
    </div>
  );
}
