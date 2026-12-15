import { useMemo, useState } from 'react';
import { findGame } from '../games';
import { navigate } from '../router';
import { useArcade, totalStars } from '@platform/store';
import { Button } from '@ui/Button';
import { StarRating } from '@ui/StarRating';
import { DIFF_LABEL } from '@ui/difficulty';
import { IconBack, IconHeart, IconLock } from '@ui/icons';

export function Levels({ gameId }: { gameId: string }) {
  const game = findGame(gameId);
  const progress = useArcade((s) => s.progress);
  const shelves = useArcade((s) => s.library) ?? {};
  const setShelf = useArcade((s) => s.setShelf);
  const [filter, setFilter] = useState<'all' | number>('all');

  const data = game?.useLevels ? game.useLevels() : { levels: [], loading: false };

  const shown = useMemo(
    () => (filter === 'all' ? data.levels : data.levels.filter((l) => l.difficulty === filter)),
    [data.levels, filter],
  );

  if (!game) {
    return (
      <div className="p-8 text-center text-muted-fg">
        没有这个游戏。
        <Button className="ml-2" onClick={() => navigate({ name: 'home' })}>
          回大厅
        </Button>
      </div>
    );
  }

  const stars = totalStars(progress, game.id);
  const total = data.levels.length;
  const wanted = shelves[game.id] === 'want';

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-12 pt-4">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" icon={<IconBack size={18} />} onClick={() => navigate({ name: 'home' })}>
          大厅
        </Button>
        <button
          type="button"
          aria-label={wanted ? `把${game.title.zh}移出我的游戏` : `把${game.title.zh}加入我的游戏`}
          aria-pressed={wanted}
          onClick={() => setShelf(game.id, wanted ? null : 'want')}
          className="pressable inline-flex h-9 items-center gap-1 rounded-full border-2 border-primary/20 bg-primary-soft px-3 text-xs font-medium text-primary"
        >
          <IconHeart size={14} style={wanted ? { fill: 'currentColor' } : undefined} />
          {wanted ? '已在我的游戏' : '加入我的游戏'}
        </button>
      </div>

      <div className="mt-3 flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{game.title.zh}</h1>
          <p className="mt-1 text-sm text-muted-fg">{game.description.zh}</p>
        </div>
        <div className="shrink-0 text-right">
          <div className="num text-sm font-medium">
            {stars} <span className="text-muted-fg">/ {total * 3}</span>
          </div>
          <div className="text-[11px] text-muted-fg">已收集星星</div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {(['all', 0, 1, 2, 3, 4, 5] as const).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setFilter(d)}
            className={[
              'h-9 rounded-full px-3.5 text-sm font-medium transition-colors',
              filter === d ? 'bg-primary text-primary-ink' : 'bg-card text-muted-fg border-2 border-line',
            ].join(' ')}
            aria-pressed={filter === d}
          >
            {d === 'all' ? '全部' : DIFF_LABEL[d]}
          </button>
        ))}
      </div>

      {data.loading ? (
        <div className="mt-8 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className="clay-sm h-24 animate-pulse bg-muted" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <p className="clay mt-6 p-6 text-center text-sm text-muted-fg">
          这个筛选下还没有关卡。运行 <code className="rounded bg-muted px-1.5 py-0.5">npm run gen:levels</code> 生成。
        </p>
      ) : (
        <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-4">
          {shown.map((level) => {
            const idx = data.levels.findIndex((l) => l.id === level.id);
            const p = progress[game.id]?.[level.id];
            const locked = false;
            return (
              <button
                key={level.id}
                type="button"
                disabled={locked}
                onClick={() => navigate({ name: 'play', gameId: game.id, levelId: level.id })}
                className={[
                  'clay-sm relative flex aspect-[4/3] flex-col items-center justify-center gap-1 p-2',
                  'pressable transition-transform hover:-translate-y-0.5',
                  p ? 'bg-card' : 'bg-card',
                ].join(' ')}
                aria-label={`第 ${idx + 1} 关 ${level.name}，${DIFF_LABEL[level.difficulty]}，${p?.stars ?? 0} 星`}
              >
                <span className="absolute left-2 top-1.5 text-[11px] font-medium text-muted-fg num">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                {locked && (
                  <span className="absolute right-2 top-1.5 text-muted-fg">
                    <IconLock size={12} />
                  </span>
                )}
                <span className="mt-2 text-sm font-medium leading-tight">{level.name}</span>
                <span className="text-[10px] text-muted-fg">
                  {level.detail ?? `${level.pieces?.length ?? 7} 块`} · {DIFF_LABEL[level.difficulty]}
                </span>
                {level.tip && (
                  <span className="line-clamp-2 px-1 text-center text-[9px] leading-tight text-muted-fg/70">
                    {level.tip}
                  </span>
                )}
                {p?.stars ? <StarRating stars={p.stars} size={12} /> : <span className="text-[10px] text-muted-fg/60">未通关</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
