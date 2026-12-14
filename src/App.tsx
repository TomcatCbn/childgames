import { Suspense, useEffect } from 'react';
import { useRoute, navigate } from './router';
import { findGame } from './games';
import { useArcade, pullRemote } from '@platform/store';
import { Home } from './pages/Home';
import { Levels } from './pages/Levels';
import { Settings } from './pages/Settings';
import type { GameProgress } from '@sdk/types';

export function App() {
  const route = useRoute();
  const theme = useArcade((s) => s.settings.theme);
  const reduceMotion = useArcade((s) => s.settings.reduceMotion);
  const profileId = useArcade((s) => s.profileId);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.body.style.background = theme === 'dark' ? '#170f1c' : '#fdf2f8';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#170f1c' : '#fdf2f8');
  }, [theme]);

  useEffect(() => {
    document.documentElement.classList.toggle('no-motion', reduceMotion);
  }, [reduceMotion]);

  useEffect(() => {
    void pullRemote(profileId);
  }, [profileId]);

  if (route.name === 'play') {
    return <PlayPage gameId={route.gameId} levelId={route.levelId} />;
  }

  return (
    <div className="min-h-[100dvh] pb-[env(safe-area-inset-bottom)]">
      {route.name === 'home' && <Home />}
      {route.name === 'levels' && <Levels gameId={route.gameId} />}
      {route.name === 'settings' && <Settings />}
      {route.name === 'notfound' && (
        <div className="p-10 text-center text-muted-fg">
          页面不存在。{' '}
          <button className="text-primary underline" onClick={() => navigate({ name: 'home' })}>
            回大厅
          </button>
        </div>
      )}
    </div>
  );
}

/** 排查用：URL 带 ?diag=1 时在右下角显示当前构建 hash，方便确认手机有没有加载到最新版 */
function BuildTag() {
  if (!new URLSearchParams(window.location.search).has('diag')) return null;
  const src = Array.from(document.querySelectorAll('script[src]'))
    .map((s) => s.getAttribute('src') || '')
    .join(' ');
  const hash = src.match(/index-([A-Za-z0-9_-]+)\.js/)?.[1] ?? 'dev';
  return (
    <div className="num pointer-events-none fixed bottom-1 right-1 z-[999] rounded bg-fg/80 px-1.5 py-0.5 text-[10px] text-card">
      {hash}
    </div>
  );
}

function PlayPage({ gameId, levelId }: { gameId: string; levelId: string }) {  const game = findGame(gameId);
  const settings = useArcade((s) => s.settings);
  const complete = useArcade((s) => s.complete);
  const data = game?.useLevels ? game.useLevels() : { levels: [], loading: false };

  if (!game) {
    return (
      <div className="p-10 text-center">
        没有这个游戏。
        <button className="ml-2 text-primary underline" onClick={() => navigate({ name: 'home' })}>
          回大厅
        </button>
      </div>
    );
  }

  const idx = data.levels.findIndex((l) => l.id === levelId);
  const next = idx >= 0 ? data.levels[idx + 1] : undefined;
  const GameComponent = game.Component;

  const handleComplete = (p: GameProgress) => {
    complete(game.id, p);
  };

  return (
    <div className="h-[100dvh] w-full select-none overflow-hidden px-3 pb-[env(safe-area-inset-bottom)] pt-2 sm:px-5 sm:pt-3">
      <BuildTag />
      <Suspense
        fallback={
          <div className="flex h-full items-center justify-center text-sm text-muted-fg">正在加载游戏…</div>
        }
      >
        <GameComponent
          key={`${game.id}:${levelId}`}
          levelId={levelId}
          levelIndex={idx < 0 ? 0 : idx}
          settings={settings}
          onComplete={handleComplete}
          onExit={() => navigate({ name: 'levels', gameId: game.id })}
          onNext={() => {
            if (next) navigate({ name: 'play', gameId: game.id, levelId: next.id });
          }}
          hasNext={Boolean(next)}
        />
      </Suspense>
    </div>
  );
}
