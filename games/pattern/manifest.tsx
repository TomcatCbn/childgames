import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { PATTERN_LEVELS } from './content';

const PatternGame = lazy(() => import('./PatternGame').then((m) => ({ default: m.PatternGame })));

/** 大厅缩略图：小火车 + 规律车厢 + 缺一节的车厢 */
function Preview({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
      {/* 车头 */}
      <rect x="6" y="30" width="24" height="22" rx="6" fill="#ec4899" />
      <rect x="12" y="34" width="10" height="8" rx="2" fill="#fff" opacity="0.85" />
      <rect x="17" y="22" width="7" height="10" rx="2" fill="#be185d" />
      <circle cx="14" cy="56" r="5" fill="#7c3aed" />
      <circle cx="26" cy="56" r="5" fill="#7c3aed" />
      {/* 规律车厢：圆、三角、圆、三角 */}
      {[0, 1, 2].map((i) => {
        const x = 36 + i * 20;
        return (
          <g key={i}>
            <rect x={x} y="30" width="16" height="22" rx="5" fill="#ede9fe" stroke="#a78bfa" strokeWidth="2" />
            {i % 2 === 0 ? (
              <circle cx={x + 8} cy="41" r="4.5" fill="#f59e0b" />
            ) : (
              <path d={`M${x + 8} 35 L${x + 13} 45 L${x + 3} 45 Z`} fill="#8b5cf6" />
            )}
            <circle cx={x + 4} cy="56" r="3.6" fill="#7c3aed" />
            <circle cx={x + 12} cy="56" r="3.6" fill="#7c3aed" />
          </g>
        );
      })}
      {/* 缺的一节 */}
      <rect x="96" y="30" width="16" height="22" rx="5" fill="#fce7f3" stroke="#ec4899" strokeWidth="2" strokeDasharray="4 3" />
      <text x="104" y="46" textAnchor="middle" fontSize="13" fontWeight="700" fill="#ec4899">
        ?
      </text>
    </svg>
  );
}

function usePatternLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      PATTERN_LEVELS.map((l) => ({
        id: l.id,
        name: l.name,
        difficulty: l.difficulty,
        tip: l.tip,
        detail: `${l.rounds.length} 题 · ${l.rounds.some((r) => r.counts) ? '循环/递增规律' : '循环规律'}`,
        parSteps: l.rounds.length,
        parTimeSec: l.parTimeSec,
      })),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'pattern',
  slug: 'pattern',
  title: { zh: '规律小火车', en: 'Pattern Train' },
  description: {
    zh: '看车厢是怎么排的，从选项里选出下一节该坐哪个图案。两种轮流、三个一轮、越变越多，看仔细再选。',
    en: 'Look at the train cars, then pick the next car that continues the pattern.',
  },
  accent: 'primary',
  order: 9,
  tags: [
    { zh: '规律', en: 'Patterns' },
    { zh: '观察', en: 'Observation' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: usePatternLevels,
  Component: PatternGame,
};
export default manifest;
