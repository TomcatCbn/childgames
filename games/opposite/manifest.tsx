import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { ActionArt } from './actions';
import { MODE_LABEL, OPP_LEVELS } from './levels';

const OppositeGame = lazy(() => import('./OppositeGame').then((m) => ({ default: m.OppositeGame })));

/** 大厅缩略图：一张「起立」卡 → 箭头 → 一张「蹲下」卡 */
function Preview({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
      <g transform="translate(2,10) scale(0.6)">
        <ActionArt id="stand" />
      </g>
      <path
        d="M60 40 H66 M62 35 L67 40 L62 45"
        fill="none"
        stroke="#ec4899"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <g transform="translate(62,10) scale(0.6)">
        <ActionArt id="squat" />
      </g>
    </svg>
  );
}

function useOppLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      OPP_LEVELS.map((l) => ({
        id: l.id,
        name: l.name,
        difficulty: l.difficulty,
        tip: l.tip,
        detail: `${MODE_LABEL[l.mode]} · ${l.rounds} 题`,
        parSteps: l.rounds,
      })),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'opposite',
  slug: 'opposite',
  title: { zh: '听做相反', en: 'Listen & Opposites' },
  description: {
    zh: '听口令选动作图卡。中班听到什么就选什么；大班要做相反的——听到「起立」得选「蹲下」。练倾听，也练管住自己。',
    en: 'Listen to a spoken command and pick the action card. Older kids must pick the opposite one.',
  },
  accent: 'accent',
  order: 5,
  tags: [
    { zh: '倾听', en: 'Listening' },
    { zh: '动作', en: 'Movement' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: useOppLevels,
  Component: OppositeGame,
};
export default manifest;
