import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { MEMORY_LEVELS } from './content';

const MemoryGame = lazy(() => import('./MemoryGame').then((m) => ({ default: m.MemoryGame })));

/** 大厅缩略图：两张扣着的牌 + 一张翻开的圆 + 一张已配对的圆 */
function Preview({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 110 80" className={className} aria-hidden="true">
      <rect x="8" y="8" width="42" height="28" rx="9" fill="#8b5cf6" />
      <text x="29" y="29" textAnchor="middle" fontSize="17" fontWeight="700" fill="#ffffff">
        ?
      </text>
      <rect x="60" y="8" width="42" height="28" rx="9" fill="#8b5cf6" />
      <text x="81" y="29" textAnchor="middle" fontSize="17" fontWeight="700" fill="#ffffff">
        ?
      </text>
      <rect x="8" y="44" width="42" height="28" rx="9" fill="#ffffff" opacity="0.92" />
      <circle cx="29" cy="58" r="9" fill="#ec4899" />
      <rect x="60" y="44" width="42" height="28" rx="9" fill="#ecfdf5" />
      <rect x="60" y="44" width="42" height="28" rx="9" fill="none" stroke="#10b981" strokeWidth="2.5" />
      <circle cx="81" cy="58" r="9" fill="#ec4899" />
    </svg>
  );
}

function useMemoryLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      MEMORY_LEVELS.map((l) => ({
        id: l.id,
        name: l.name,
        difficulty: l.difficulty,
        tip: l.tip,
        detail: `${l.pairs} 对 · ${l.pairs * 2} 张`,
        parSteps: l.pairs,
        parTimeSec: l.parTimeSec,
      })),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'memory',
  slug: 'memory',
  title: { zh: '翻翻乐', en: 'Memory Match' },
  description: {
    zh: '一次翻两张，图案一样就收走。6–10 对图卡，记住位置比翻得快更重要；点「2 人」还能轮流翻。',
    en: 'Flip two cards at a time and keep the matching pairs. Memory over speed; switch to 2 players to take turns.',
  },
  accent: 'secondary',
  order: 4,
  tags: [
    { zh: '记忆', en: 'Memory' },
    { zh: '轮流', en: 'Turn-taking' },
    { zh: '双人', en: '2P' },
  ],
  kind: 'local-multi',
  hasLevels: true,
  Preview,
  useLevels: useMemoryLevels,
  Component: MemoryGame,
};
export default manifest;
