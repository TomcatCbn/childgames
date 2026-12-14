import { GAMES } from '../games';
import { navigate } from '../router';
import { useArcade, totalStars } from '@platform/store';
import type { GameManifest } from '@sdk/types';
import { Button } from '@ui/Button';
import { StarRating } from '@ui/StarRating';
import { IconChevron, IconGear, IconPlay, IconStar, IconTrophy } from '@ui/icons';

export function Home() {
  const progress = useArcade((s) => s.progress);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-10 pt-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-primary">局域网游戏厅</p>
          <h1 className="mt-1 text-[28px] font-semibold leading-tight">七巧游戏厅</h1>
          <p className="mt-1 max-w-sm text-sm text-muted-fg">
            手机扫同一网段的地址就能玩。{GAMES.length} 款小游戏：动手拼、动脑想、开口说，中班大班都能玩。
          </p>
        </div>
        <a
          href="#/settings"
          aria-label="设置"
          className="clay-sm flex h-11 w-11 shrink-0 items-center justify-center text-muted-fg"
        >
          <IconGear size={20} />
        </a>
      </header>

      <div className="mt-6 grid gap-4">
        {GAMES.map((game) => (
          <GameCard key={game.id} game={game} progress={progress} />
        ))}
      </div>

      <div className="clay-sm mt-6 flex items-center gap-3 p-4 text-sm text-muted-fg">
        <IconTrophy size={20} />
        <span>
          本机进度会自动保存在这个浏览器，配置了局域网服务后还会同步到服务器。
        </span>
      </div>
    </div>
  );
}

function GameCard({
  game,
  progress,
}: {
  game: GameManifest;
  progress: ReturnType<typeof useArcade.getState>['progress'];
}) {
  const levelsHook = game.useLevels ? game.useLevels() : { levels: [], loading: false };
  const total = levelsHook.levels.length;
  const diffs = new Set(levelsHook.levels.map((l) => l.difficulty)).size;
  const stars = totalStars(progress, game.id);
  const cleared = Object.keys(progress[game.id] ?? {}).length;
  const Preview = game.Preview;
  const accentBg =
    game.accent === 'primary'
      ? 'bg-primary'
      : game.accent === 'secondary'
        ? 'bg-secondary'
        : 'bg-accent';

  return (
    <article className="clay overflow-hidden">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div className="relative flex h-28 w-full items-center justify-center rounded-[16px] bg-primary-soft/70 sm:w-40">
          {Preview ? <Preview className="h-full w-full p-2" /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">{game.title.zh}</h2>
            {cleared > 0 && (
              <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[11px] font-medium">
                {cleared} 关已通
              </span>
            )}
          </div>
          <p className="mt-1 text-sm leading-relaxed text-muted-fg">{game.description.zh}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-fg">
            {game.tags.map((t) => (
              <span key={t.zh} className="rounded-full bg-muted px-2 py-0.5">
                {t.zh}
              </span>
            ))}
            {total > 0 && (
              <span className="flex items-center gap-1 num">
                <IconStar size={13} style={{ color: 'var(--color-accent)', fill: 'var(--color-accent)' }} />
                <span>
                  {stars} / {total * 3}
                </span>
              </span>
            )}
          </div>
        </div>
        <div className="shrink-0">
          <Button
            size="md"
            icon={<IconPlay size={18} />}
            onClick={() => navigate({ name: 'levels', gameId: game.id })}
          >
            {cleared > 0 ? '继续' : '开始'}
          </Button>
        </div>
      </div>
      <div className={`h-1.5 w-full ${accentBg}`} style={{ opacity: 0.85 }} />
      <button
        type="button"
        onClick={() => navigate({ name: 'levels', gameId: game.id })}
        className="flex w-full items-center justify-between px-4 py-2.5 text-xs text-muted-fg hover:text-fg"
      >
        <span>共 {levelsHook.loading ? '…' : total} 关 · {levelsHook.loading ? '…' : diffs} 档难度</span>
        <IconChevron size={16} />
      </button>
    </article>
  );
}
