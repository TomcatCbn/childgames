import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { PATCH_LEVELS } from './content';

const PatchGame = lazy(() => import('./PatchGame').then((m) => ({ default: m.PatchGame })));

/** 大厅缩略图：一面缺了一块砖的小砖墙 */
function Preview({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
      {[0, 1, 2].map((c) => {
        const x = 12 + c * 33;
        const colors = ['#f472b6', '#fbbf24', '#a78bfa'];
        return (
          <g key={c}>
            {[0, 1].map((r) => {
              if (c === 2 && r === 1) {
                return (
                  <g key={r}>
                    <rect
                      x={x}
                      y={10 + r * 31}
                      width="28"
                      height="26"
                      rx="6"
                      fill="#fce7f3"
                      stroke="#ec4899"
                      strokeWidth="2"
                      strokeDasharray="4 3"
                    />
                    <text x={x + 14} y={28 + r * 31} textAnchor="middle" fontSize="14" fontWeight="700" fill="#ec4899">
                      ?
                    </text>
                  </g>
                );
              }
              return (
                <g key={r}>
                  <rect
                    x={x}
                    y={10 + r * 31}
                    width="28"
                    height="26"
                    rx="6"
                    fill={colors[c]}
                    stroke={r === 0 ? '#1f2937' : '#9d174d'}
                    strokeOpacity="0.35"
                    strokeWidth="2.5"
                  />
                  {r === 0 ? (
                    <g fill="#ffffff" opacity="0.75">
                      <circle cx={x + 8} cy={18} r="2.4" />
                      <circle cx={x + 20} cy={18} r="2.4" />
                      <circle cx={x + 8} cy={28} r="2.4" />
                      <circle cx={x + 20} cy={28} r="2.4" />
                    </g>
                  ) : (
                    <g stroke="#ffffff" strokeWidth="3" opacity="0.7" strokeLinecap="round">
                      <path d={`M${x + 7} ${10 + r * 31 + 19} L${x + 15} ${10 + r * 31 + 7}`} />
                      <path d={`M${x + 15} ${10 + r * 31 + 20} L${x + 23} ${10 + r * 31 + 8}`} />
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

function usePatchLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      PATCH_LEVELS.map((l) => ({
        id: l.id,
        name: l.name,
        difficulty: l.difficulty,
        tip: l.tip,
        detail: `${l.rounds.length} 题 · ${l.rounds[0].kind === 'half' ? '找另一半' : '补墙缺块'}`,
        parSteps: l.rounds.length,
        parTimeSec: l.parTimeSec,
      })),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'patch',
  slug: 'patch',
  title: { zh: '补缺小工匠', en: 'Patch & Match' },
  description: {
    zh: '蝴蝶、房子、小树、小花都缺了一半，找出对称的另一半；砖墙缺了一块，看颜色和花纹把它补上。',
    en: 'Find the matching symmetric half, or pick the brick whose color and pattern fill the wall.',
  },
  accent: 'primary',
  order: 12,
  tags: [
    { zh: '对称', en: 'Symmetry' },
    { zh: '视觉空间', en: 'Visual' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: usePatchLevels,
  Component: PatchGame,
};
export default manifest;
