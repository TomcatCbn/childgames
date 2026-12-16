import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { BALANCE_LEVELS } from './content';

const BalanceGame = lazy(() => import('./BalanceGame').then((m) => ({ default: m.BalanceGame })));

/** 大厅缩略图：一架小天平，左边 3 个果子、右边 2 个 */
function Preview({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
      {/* 底座与支柱 */}
      <rect x="38" y="68" width="44" height="6" rx="3" fill="#b45309" />
      <polygon points="60,28 74,68 46,68" fill="#fcd34d" stroke="#b45309" strokeWidth="2.5" strokeLinejoin="round" />
      {/* 横梁 */}
      <g transform="rotate(-7 60 30)">
        <rect x="12" y="27" width="96" height="5" rx="2.5" fill="#b45309" />
      </g>
      {/* 左盘：3 个 */}
      <g>
        <rect x="10" y="46" width="40" height="9" rx="4.5" fill="#fde68a" stroke="#d97706" strokeWidth="1.6" />
        <circle cx="20" cy="42" r="5.5" fill="#ef4444" />
        <circle cx="30" cy="42" r="5.5" fill="#ef4444" />
        <circle cx="40" cy="42" r="5.5" fill="#ef4444" />
      </g>
      {/* 右盘：2 个 */}
      <g>
        <rect x="70" y="34" width="40" height="9" rx="4.5" fill="#fde68a" stroke="#d97706" strokeWidth="1.6" />
        <circle cx="82" cy="30" r="5.5" fill="#f59e0b" />
        <circle cx="94" cy="30" r="5.5" fill="#f59e0b" />
      </g>
    </svg>
  );
}

function useBalanceLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      BALANCE_LEVELS.map((l) => ({
        id: l.id,
        name: l.name,
        difficulty: l.difficulty,
        tip: l.tip,
        detail: `${l.rounds.length} 题 · ${l.mode === 'compare' ? '比多少' : l.mode === 'equalize' ? '变一样多' : '比多少/变一样多'}`,
        parSteps: l.rounds.length,
        parTimeSec: l.parTimeSec,
      })),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'balance',
  slug: 'balance',
  title: { zh: '数字天平', en: 'Number Balance' },
  description: {
    zh: '看天平两边的果子：哪边多、哪边少、一样多？点 ＋ / − 加一个或拿走一个，让天平重新平衡。',
    en: 'Compare the fruits on both pans, then add or take away one at a time to balance the scale.',
  },
  accent: 'accent',
  order: 11,
  tags: [
    { zh: '数感', en: 'Number Sense' },
    { zh: '比较', en: 'Comparing' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: useBalanceLevels,
  Component: BalanceGame,
};
export default manifest;
