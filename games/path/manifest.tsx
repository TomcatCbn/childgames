import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { PATH_LEVELS } from './content';

const PathGame = lazy(() => import('./PathGame').then((m) => ({ default: m.PathGame })));

/** 大厅缩略图：小地图、一条虚线小路、小机器人和家 */
function Preview({ className }: { className?: string }) {
  const cell = 22;
  const ox = 12;
  const oy = 4;
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
      <rect x={ox - 3} y={oy - 2} width={cell * 4 + 6} height={cell * 4 + 4} rx="8" fill="#eef2ff" stroke="#c7d2fe" strokeWidth="2" />
      {Array.from({ length: 4 }, (_, r) =>
        Array.from({ length: 4 }, (_, c) => (
          <rect
            key={`${r}-${c}`}
            x={ox + c * cell + 1}
            y={oy + r * cell + 1}
            width={cell - 2}
            height={cell - 2}
            rx="4"
            fill={r === 1 && c === 1 ? '#cbd5e1' : '#ffffff'}
          />
        )),
      )}
      {/* 虚线小路：从右下角走到右上角 */}
      <path
        d={`M${ox + 3 * cell + 11} ${oy + 3 * cell + 11} V${oy + 1 * cell + 11} H${ox + 2 * cell + 11} V${oy + 0 * cell + 11}`}
        fill="none"
        stroke="#f59e0b"
        strokeWidth="3"
        strokeDasharray="4 4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* 机器人 */}
      <circle cx={ox + 3 * cell + 11} cy={oy + 3 * cell + 11} r="8" fill="#ec4899" />
      <circle cx={ox + 3 * cell + 9} cy={oy + 3 * cell + 9} r="1.6" fill="#fff" />
      <circle cx={ox + 3 * cell + 14} cy={oy + 3 * cell + 9} r="1.6" fill="#fff" />
      {/* 家 */}
      <path
        d={`M${ox + 2 * cell + 4} ${oy + 12} L${ox + 2 * cell + 11} ${oy + 4} L${ox + 2 * cell + 18} ${oy + 12} Z`}
        fill="#ef4444"
      />
      <rect x={ox + 2 * cell + 6} y={oy + 12} width="10" height="8" rx="1.5" fill="#fde68a" stroke="#b45309" strokeWidth="1.2" />
    </svg>
  );
}

function usePathLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      PATH_LEVELS.map((l) => ({
        id: l.id,
        name: l.name,
        difficulty: l.difficulty,
        tip: l.tip,
        detail: `${l.size}×${l.size} 地图 · 最少 ${l.parSteps} 步`,
        parSteps: l.parSteps,
        parTimeSec: l.parTimeSec,
      })),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'path',
  slug: 'path',
  title: { zh: '小机器人回家', en: 'Robot Path' },
  description: {
    zh: '用上下左右方向按钮，给机器人排一条回家的路，再按「出发」看它一步一步走。先想好再动手，撞墙了可以退一步改。',
    en: 'Plan a path with arrow commands, then send the little robot home step by step.',
  },
  accent: 'secondary',
  order: 10,
  tags: [
    { zh: '空间方位', en: 'Directions' },
    { zh: '路径规划', en: 'Planning' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: usePathLevels,
  Component: PathGame,
};
export default manifest;
