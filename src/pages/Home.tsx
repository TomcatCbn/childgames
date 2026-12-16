import { useState, type ReactNode } from 'react';
import { GAMES } from '../games';
import { navigate } from '../router';
import { useArcade, totalStars } from '@platform/store';
import type { ShelfStatus } from '@platform/store';
import type { GameManifest } from '@sdk/types';
import { Button } from '@ui/Button';
import {
  IconArchive,
  IconChevron,
  IconClose,
  IconEyeOff,
  IconGear,
  IconHeart,
  IconPlay,
  IconStar,
  IconTrophy,
} from '@ui/icons';

type TabKey = 'mine' | 'all' | 'skip' | 'archive';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'mine', label: '我的游戏' },
  { key: 'all', label: '全部' },
  { key: 'skip', label: '不想玩' },
  { key: 'archive', label: '已归档' },
];

const EMPTY_COPY: Record<Exclude<TabKey, 'all'>, { title: string; desc: string }> = {
  mine: {
    title: '还没有加入的游戏',
    desc: '在「全部」里点卡片上的「加入我的游戏」，想玩的就都收在这里，不想玩的点「不想玩」收起来。',
  },
  skip: {
    title: '没有不想玩的游戏',
    desc: '在游戏卡片上点「不想玩」，它就会收到这里，大厅看起来更清爽。',
  },
  archive: {
    title: '还没有归档的游戏',
    desc: '把一款游戏的所有关卡都通关后，卡片上会出现「归档」，收进来留个纪念。',
  },
};

export function Home() {
  const progress = useArcade((s) => s.progress);
  const shelves = useArcade((s) => s.library) ?? {};
  const setShelf = useArcade((s) => s.setShelf);

  const counts: Record<TabKey, number> = {
    mine: GAMES.filter((g) => shelves[g.id] === 'want').length,
    all: GAMES.length,
    skip: GAMES.filter((g) => shelves[g.id] === 'skip').length,
    archive: GAMES.filter((g) => shelves[g.id] === 'archive').length,
  };
  // 有想玩的游戏时先看「我的游戏」，否则从「全部」开始
  const [tab, setTab] = useState<TabKey>(() => (counts.mine > 0 ? 'mine' : 'all'));

  const shown = GAMES.filter((g) => {
    const s = shelves[g.id];
    if (tab === 'all') return true;
    if (tab === 'mine') return s === 'want';
    if (tab === 'skip') return s === 'skip';
    return s === 'archive';
  });

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-10 pt-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-primary">局域网游戏厅</p>
          <h1 className="mt-1 text-[28px] font-semibold leading-tight">七巧游戏厅</h1>
          <p className="mt-1 max-w-sm text-sm text-muted-fg">
            手机扫同一网段的地址就能玩。{GAMES.length} 款小游戏：动手拼、动脑想、开口说、懂心情，中班大班都能玩。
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

      <div role="tablist" aria-label="游戏分类" className="mt-5 flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              data-tab={t.key}
              aria-selected={active}
              aria-label={`${t.label}，${counts[t.key]} 款`}
              onClick={() => setTab(t.key)}
              className={[
                'pressable inline-flex h-10 shrink-0 items-center gap-1 rounded-full border-2 px-2.5 text-[13px] font-medium',
                active
                  ? 'border-primary bg-primary text-primary-ink'
                  : 'border-line bg-card text-muted-fg',
              ].join(' ')}
            >
              {t.label}
              <span
                className={[
                  'num rounded-full px-1.5 text-[11px] leading-5',
                  active ? 'bg-white/25' : 'bg-muted',
                ].join(' ')}
              >
                {counts[t.key]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4">
        {shown.length === 0 ? (
          <ShelfEmpty tab={tab === 'all' ? 'mine' : tab} onAll={() => setTab('all')} />
        ) : (
          shown.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              progress={progress}
              shelf={shelves[game.id] ?? null}
              onShelf={setShelf}
            />
          ))
        )}
      </div>

      <div className="clay-sm mt-6 flex items-center gap-3 p-4 text-sm text-muted-fg">
        <IconTrophy size={20} />
        <span>
          本机进度和「我的游戏」分类会自动保存在这个浏览器，配置了局域网服务后进度还会同步到服务器。
        </span>
      </div>
    </div>
  );
}

function ShelfEmpty({ tab, onAll }: { tab: Exclude<TabKey, 'all'>; onAll: () => void }) {
  const copy = EMPTY_COPY[tab];
  const Icon = tab === 'mine' ? IconHeart : tab === 'skip' ? IconEyeOff : IconArchive;
  return (
    <div className="clay flex flex-col items-center gap-2 px-6 py-8 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
        <Icon size={24} />
      </span>
      <p className="text-base font-semibold">{copy.title}</p>
      <p className="max-w-xs text-sm leading-relaxed text-muted-fg">{copy.desc}</p>
      <Button variant="soft" size="sm" className="mt-2" onClick={onAll}>
        去全部游戏看看
      </Button>
    </div>
  );
}

function ShelfBadge({ shelf }: { shelf: ShelfStatus }) {
  if (shelf === 'want') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary">
        <IconHeart size={12} style={{ fill: 'currentColor' }} />
        想玩
      </span>
    );
  }
  if (shelf === 'skip') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-fg">
        <IconEyeOff size={12} />
        不想玩
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-secondary-soft px-2 py-0.5 text-[11px] font-medium text-secondary">
      <IconArchive size={12} />
      已归档
    </span>
  );
}

const SHELF_TONES = {
  primary: 'border-primary/20 bg-primary-soft text-primary',
  secondary: 'border-secondary/20 bg-secondary-soft text-secondary',
  neutral: 'border-line bg-card text-muted-fg hover:text-fg',
};

function ShelfButton({
  tone = 'neutral',
  ariaLabel,
  pressed,
  onClick,
  children,
}: {
  tone?: keyof typeof SHELF_TONES;
  ariaLabel: string;
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-pressed={pressed}
      onClick={onClick}
      className={`pressable inline-flex h-9 items-center gap-1 rounded-full border-2 px-3 text-xs font-medium ${SHELF_TONES[tone]}`}
    >
      {children}
    </button>
  );
}

function GameCard({
  game,
  progress,
  shelf,
  onShelf,
}: {
  game: GameManifest;
  progress: ReturnType<typeof useArcade.getState>['progress'];
  shelf: ShelfStatus | null;
  onShelf: (gameId: string, shelf: ShelfStatus | null) => void;
}) {
  const levelsHook = game.useLevels ? game.useLevels() : { levels: [], loading: false };
  const total = levelsHook.levels.length;
  const diffs = new Set(levelsHook.levels.map((l) => l.difficulty)).size;
  const stars = totalStars(progress, game.id);
  const cleared = Object.values(progress[game.id] ?? {}).filter((e) => e.stars >= 1).length;
  const allCleared = total > 0 && cleared >= total;
  const title = game.title.zh;
  const Preview = game.Preview;
  const accentBg =
    game.accent === 'primary'
      ? 'bg-primary'
      : game.accent === 'secondary'
        ? 'bg-secondary'
        : 'bg-accent';
  const goLevels = () => navigate({ name: 'levels', gameId: game.id });

  return (
    <article className="clay overflow-hidden">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
        <div className="relative flex h-28 w-full items-center justify-center rounded-[16px] bg-primary-soft/70 sm:w-40">
          {Preview ? <Preview className="h-full w-full p-2" /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">{title}</h2>
            {cleared > 0 && (
              <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[11px] font-medium">
                {cleared} 关已通
              </span>
            )}
            {allCleared && (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 text-[11px] font-medium">
                <IconTrophy size={12} />
                已通关
              </span>
            )}
            {shelf && <ShelfBadge shelf={shelf} />}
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
          <Button size="md" icon={<IconPlay size={18} />} onClick={goLevels}>
            {cleared > 0 ? '继续' : '开始'}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 pb-3">
        <button
          type="button"
          onClick={goLevels}
          className="mr-auto flex items-center gap-1 text-xs text-muted-fg hover:text-fg"
        >
          <span>
            共 {levelsHook.loading ? '…' : total} 关 · {levelsHook.loading ? '…' : diffs} 档难度
          </span>
          <IconChevron size={16} />
        </button>
        <div className="flex flex-wrap items-center gap-1.5">
          {shelf === 'want' && !allCleared && total > 0 && (
            <span className="text-[11px] text-muted-fg">全部通关后可归档</span>
          )}
          {shelf === 'want' ? (
            <ShelfButton
              tone="primary"
              ariaLabel={`把${title}移出我的游戏`}
              pressed
              onClick={() => onShelf(game.id, null)}
            >
              <IconHeart size={14} style={{ fill: 'currentColor' }} />
              已在我的游戏
            </ShelfButton>
          ) : shelf === 'archive' ? (
            <ShelfButton
              tone="secondary"
              ariaLabel={`取消${title}的归档`}
              onClick={() => onShelf(game.id, 'want')}
            >
              <IconArchive size={14} />
              取消归档
            </ShelfButton>
          ) : (
            <ShelfButton
              tone="primary"
              ariaLabel={`把${title}加入我的游戏`}
              onClick={() => onShelf(game.id, 'want')}
            >
              <IconHeart size={14} />
              加入我的游戏
            </ShelfButton>
          )}
          {shelf !== 'skip' && shelf !== 'archive' && (
            <ShelfButton ariaLabel={`把${title}标记为不想玩`} onClick={() => onShelf(game.id, 'skip')}>
              <IconEyeOff size={14} />
              不想玩
            </ShelfButton>
          )}
          {shelf === 'skip' && (
            <ShelfButton ariaLabel={`取消${title}的不想玩标记`} onClick={() => onShelf(game.id, null)}>
              <IconClose size={14} />
              取消标记
            </ShelfButton>
          )}
          {allCleared && shelf !== 'archive' && (
            <ShelfButton
              tone="secondary"
              ariaLabel={`把${title}归档`}
              onClick={() => onShelf(game.id, 'archive')}
            >
              <IconArchive size={14} />
              归档
            </ShelfButton>
          )}
        </div>
      </div>

      <div className={`h-1.5 w-full ${accentBg}`} style={{ opacity: 0.85 }} />
    </article>
  );
}
