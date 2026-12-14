import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { GameHeader } from '@ui/GameHeader';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import { hashString, mulberry32, shuffle } from '@sdk/random';
import { RULE_LABEL, SORT_LEVELS, type Rule, type SortLevel } from './levels';
import {
  COLOR_LABEL,
  SHAPE_LABEL,
  ShapeAsset,
  ShapePatternDefs,
  type ColorId,
  type ShapeId,
} from './symbols';

interface PoolCard {
  uid: string;
  shape: ShapeId;
  color: ColorId;
}

interface Home {
  key: string;
  label: string;
  iconShape: ShapeId;
  iconColor?: ColorId;
}

/** 一个关卡里的「家」：按形状 / 按颜色 / 颜色×形状 三种排法 */
function homesOf(level: SortLevel): Home[] {
  if (level.rule === 'shape') {
    return level.shapes.map((s) => ({
      key: `s:${s}`,
      label: SHAPE_LABEL[s],
      iconShape: s,
    }));
  }
  if (level.rule === 'color') {
    return level.colors.map((c) => ({
      key: `c:${c}`,
      label: COLOR_LABEL[c],
      iconShape: 'circle' as ShapeId,
      iconColor: c,
    }));
  }
  const out: Home[] = [];
  for (const c of level.colors) {
    for (const s of level.shapes) {
      out.push({
        key: `b:${s}:${c}`,
        label: `${COLOR_LABEL[c]}${SHAPE_LABEL[s]}`,
        iconShape: s,
        iconColor: c,
      });
    }
  }
  return out;
}

function keyOf(card: { shape: ShapeId; color: ColorId }, rule: Rule): string {
  if (rule === 'shape') return `s:${card.shape}`;
  if (rule === 'color') return `c:${card.color}`;
  return `b:${card.shape}:${card.color}`;
}

function labelOf(card: { shape: ShapeId; color: ColorId }, rule: Rule): string {
  if (rule === 'shape') return SHAPE_LABEL[card.shape];
  if (rule === 'color') return COLOR_LABEL[card.color];
  return `${COLOR_LABEL[card.color]}${SHAPE_LABEL[card.shape]}`;
}

function homeCols(count: number): number {
  if (count <= 3) return count;
  if (count === 4) return 2;
  return 3;
}

export function SortHomeGame({ levelId, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => SORT_LEVELS.find((l) => l.id === levelId) ?? SORT_LEVELS[0],
    [levelId],
  );
  const homes = useMemo(() => homesOf(level), [level]);

  const [runId, setRunId] = useState(0);
  const initialPool = useMemo<PoolCard[]>(
    () =>
      shuffle(
        level.cards.map((c, i) => ({ uid: `c${i}`, shape: c.shape, color: c.color })),
        mulberry32(hashString(`${level.id}:${runId}`)),
      ),
    [level, runId],
  );

  const [pool, setPool] = useState<PoolCard[]>(initialPool);
  const [bins, setBins] = useState<Record<string, PoolCard[]>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [wrongTries, setWrongTries] = useState<Record<string, number>>({});
  const [badHome, setBadHome] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<{ stars: number; ms: number; steps: number; mistakes: number } | null>(
    null,
  );
  const stats = useRef({ mistakes: 0, steps: 0, start: Date.now() });
  const done = result !== null;

  const msgTimer = useRef<number | null>(null);
  const say = useCallback((text: string, ms = 3200) => {
    setMsg(text);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(null), ms);
  }, []);

  useEffect(() => {
    setPool(initialPool);
    setBins({});
    setSelected(null);
    setWrongTries({});
    setBadHome(null);
    setMsg(null);
    setSeconds(0);
    setResult(null);
    stats.current = { mistakes: 0, steps: 0, start: Date.now() };
  }, [initialPool]);

  useEffect(
    () => () => {
      if (msgTimer.current) window.clearTimeout(msgTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (done) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [done, level, runId]);

  useEffect(() => {
    if (!badHome) return;
    const t = window.setTimeout(() => setBadHome(null), 480);
    return () => window.clearTimeout(t);
  }, [badHome]);

  const finish = useCallback(() => {
    const s = stats.current;
    const ms = Math.max(1000, Date.now() - s.start);
    const stars = s.mistakes === 0 ? 3 : s.mistakes <= 2 ? 2 : 1;
    setResult({ stars, ms, steps: s.steps, mistakes: s.mistakes });
    sfx.win();
    haptic(40);
    onComplete({ levelId: level.id, stars, ms, steps: s.steps });
  }, [level.id, onComplete]);

  const selectedCard = selected ? (pool.find((c) => c.uid === selected) ?? null) : null;
  /** 同一张卡放错两次后，把正确的家轻轻圈出来（支架，不直接替孩子放） */
  const hintKey =
    selectedCard && (wrongTries[selectedCard.uid] ?? 0) >= 2 ? keyOf(selectedCard, level.rule) : null;

  const tryPlace = useCallback(
    (home: Home) => {
      if (done) return;
      if (!selectedCard) {
        say('先点一个图形宝宝，再点它的家');
        return;
      }
      const label = labelOf(selectedCard, level.rule);
      if (keyOf(selectedCard, level.rule) === home.key) {
        const next = pool.filter((c) => c.uid !== selectedCard.uid);
        stats.current.steps += 1;
        setPool(next);
        setBins((b) => ({ ...b, [home.key]: [...(b[home.key] ?? []), selectedCard] }));
        setSelected(null);
        setMsg(null);
        sfx.pick();
        haptic(8);
        if (next.length === 0) finish();
        return;
      }
      stats.current.mistakes += 1;
      stats.current.steps += 1;
      setBadHome(home.key);
      setWrongTries((w) => ({ ...w, [selectedCard.uid]: (w[selectedCard.uid] ?? 0) + 1 }));
      sfx.error();
      haptic(24);
      say(`它是${label}，要找「${label}」的家哦，再看看哪一个才是？`);
    },
    [done, finish, pool, say, selectedCard, level.rule],
  );

  const cols = homeCols(homes.length);
  const compact = homes.length >= 6;

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <ShapePatternDefs />
      <GameHeader
        title={level.name}
        badge={diffLabel(level.difficulty)}
        sub={`${RULE_LABEL[level.rule]} · 把图形宝宝送回自己的家`}
        onExit={onExit}
        right={
          <>
            <div className="num text-sm font-medium">{formatTime(seconds)}</div>
            <div className="num text-[11px] text-muted-fg">还剩 {pool.length} 个</div>
          </>
        }
      />

      <main className="mx-auto flex min-h-0 w-full max-w-[440px] flex-1 flex-col justify-center gap-2.5 py-2">
        <div
          className="grid gap-2"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {homes.map((home) => {
            const placed = bins[home.key] ?? [];
            const flash = badHome === home.key;
            const hint = hintKey === home.key;
            return (
              <button
                key={home.key}
                type="button"
                onClick={() => tryPlace(home)}
                aria-label={`把图形宝宝送回${home.label}的家`}
                className={[
                  'flex flex-col items-center justify-center gap-1 rounded-[16px] border-2 px-1.5 pb-1.5 pt-2',
                  'pressable transition-colors',
                  flash
                    ? 'border-danger bg-danger/10'
                    : hint
                      ? 'border-accent bg-accent/10'
                      : 'border-line bg-card',
                ].join(' ')}
                style={{ boxShadow: 'var(--shadow-clay-sm)' }}
              >
                <div className={compact ? 'flex h-7 w-7 items-center justify-center' : 'flex h-10 w-10 items-center justify-center'}>
                  <ShapeAsset
                    shape={home.iconShape}
                    color={home.iconColor}
                    className={compact ? 'h-7 w-7' : 'h-10 w-10'}
                  />
                </div>
                <span className="text-[11.5px] font-medium leading-none">{home.label}</span>
                <div className="flex min-h-[18px] flex-wrap items-center justify-center gap-0.5">
                  {placed.map((c) => (
                    <ShapeAsset key={c.uid} shape={c.shape} color={c.color} className="pop-in h-[18px] w-[18px]" />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        <p
          className={[
            'min-h-[2.4em] px-1 text-center text-[12.5px] leading-tight',
            msg ? 'font-medium text-fg' : 'text-muted-fg',
          ].join(' ')}
        >
          {msg ?? level.tip}
        </p>

        <div className="flex min-h-[84px] flex-wrap items-center justify-center gap-2 rounded-[18px] border-2 border-line bg-muted/70 p-2.5">
          {pool.length === 0 ? (
            <span className="py-3 text-sm text-muted-fg">都回家啦！</span>
          ) : (
            pool.map((c) => {
              const sel = selected === c.uid;
              return (
                <button
                  key={c.uid}
                  type="button"
                  onClick={() => {
                    setSelected(sel ? null : c.uid);
                    setMsg(null);
                    sfx.tap();
                    haptic(6);
                  }}
                  aria-label={`${labelOf(c, level.rule)}图形宝宝${sel ? '，已选中' : ''}`}
                  aria-pressed={sel}
                  className={[
                    'flex h-16 w-16 items-center justify-center rounded-[16px] border-2 bg-card pressable',
                    sel
                      ? 'border-primary bg-primary-soft ring-2 ring-primary/30'
                      : 'border-line',
                  ].join(' ')}
                  style={{
                    boxShadow: 'var(--shadow-clay-sm)',
                    transform: sel ? 'translateY(-3px)' : undefined,
                  }}
                >
                  <ShapeAsset shape={c.shape} color={c.color} className="h-12 w-12" />
                </button>
              );
            })
          )}
        </div>
      </main>

      {result && (
        <WinOverlay
          stars={result.stars}
          title="全部回家啦！"
          stats={
            <>
              用时 <span className="num font-medium text-fg">{formatTime(Math.round(result.ms / 1000))}</span> ·{' '}
              {result.mistakes === 0 ? '一次都没放错' : `放错 ${result.mistakes} 次`}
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
