import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { HUDDLE_LEVELS, HUG_COLORS } from './content';
import { ShapeCharArt } from './chars';

const HuddleGame = lazy(() => import('./HuddleGame').then((m) => ({ default: m.HuddleGame })));

/** 大厅缩略图：三个图形宝宝被一个呼啦圈圈在一起 */
function Preview({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
      <ellipse
        cx="60"
        cy="42"
        rx="52"
        ry="32"
        fill="#fef3c7"
        stroke="#f59e0b"
        strokeWidth="3.5"
      />
      <g transform="translate(10,22) scale(0.34)">
        <ShapeCharArt shape="circle" color={HUG_COLORS[0]} />
      </g>
      <g transform="translate(44,18) scale(0.36)">
        <ShapeCharArt shape="triangle" color={HUG_COLORS[2]} />
      </g>
      <g transform="translate(76,22) scale(0.34)">
        <ShapeCharArt shape="square" color={HUG_COLORS[1]} />
      </g>
    </svg>
  );
}

function useHuddleLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      HUDDLE_LEVELS.map((l) => ({
        id: l.id,
        name: l.name,
        difficulty: l.difficulty,
        tip: l.tip,
        detail: `${l.rounds.length} 轮 · ${[...new Set(l.rounds.map((r) => r.size))].join('/')} 个一抱`,
        parSteps: l.rounds.reduce((n, r) => n + r.count / r.size, 0),
        parTimeSec: l.parTimeSec,
      })),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'huddle',
  slug: 'huddle',
  title: { zh: '图形抱团', en: 'Huddle Up' },
  description: {
    zh: '听口令「N 个抱一团」，点出正好 N 个图形宝宝，再按「抱一团」。数一数、等一等，正好抱完才算数。',
    en: 'Hear the number, tap exactly that many shape friends, then huddle them together.',
  },
  accent: 'secondary',
  order: 8,
  tags: [
    { zh: '数感', en: 'Counting' },
    { zh: '听指令', en: 'Listening' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: useHuddleLevels,
  Component: HuddleGame,
};
export default manifest;
