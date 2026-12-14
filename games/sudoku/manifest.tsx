import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import raw from './levels.json';
import { PALETTES, ShapeArt } from './symbols';
import type { SudokuLevel } from './SudokuGame';

const SudokuGame = lazy(() => import('./SudokuGame').then((m) => ({ default: m.SudokuGame })));

const LEVELS = (raw as unknown as { levels: SudokuLevel[] }).levels;

/** 预览图直接用一条真解，说明「每行每列每宫都不重复」 */
const SOLVED = [0, 1, 2, 3, 2, 3, 0, 1, 1, 0, 3, 2, 3, 2, 1, 0];

function Preview({ className }: { className?: string }) {
  const ids = PALETTES.p0;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <rect x="1" y="1" width="98" height="98" rx="10" fill="#ffffff" opacity="0.85" />
      {/* 16 个格子，格子 25 见方，图形按 18 见方居中：坐标全是手算好的常量，
          避免用 HTML 网格 + 百分比高度导致的拉伸（这版踩过）。 */}
      {SOLVED.map((v, i) => {
        const r = Math.floor(i / 4);
        const c = i % 4;
        return (
          <g key={i} transform={`translate(${c * 25 + 3.5},${r * 25 + 3.5}) scale(0.18)`}>
            <ShapeArt id={ids[v]} />
          </g>
        );
      })}
      {/* 2×2 的宫线 */}
      <g stroke="#f0d5e4" strokeWidth="1.6" strokeLinecap="round">
        <line x1="50" y1="4" x2="50" y2="96" />
        <line x1="4" y1="50" x2="96" y2="50" />
      </g>
      <rect x="1" y="1" width="98" height="98" rx="10" fill="none" stroke="#f0d5e4" strokeWidth="2" />
    </svg>
  );
}

function useSudokuLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      LEVELS.map((l) => ({
        id: l.id,
        name: l.name,
        difficulty: l.difficulty,
        tip: l.tip,
        detail: `4×4 · 空 ${l.blanks} 格`,
        parSteps: l.parSteps,
        parTimeSec: l.parTimeSec,
      })),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'sudoku',
  slug: 'sudoku',
  title: { zh: '图形数独', en: 'Shape Sudoku' },
  description: {
    zh: '4×4 四宫格，四种图形各出现一次。不用算数，只靠排除法就能填满，适合 5–6 岁。',
    en: 'A 4×4 grid where every shape appears once per row, column, and box. Pure deduction, no math.',
  },
  accent: 'secondary',
  order: 2,
  tags: [
    { zh: '推理', en: 'Logic' },
    { zh: '数独', en: 'Sudoku' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: useSudokuLevels,
  Component: SudokuGame,
};
export default manifest;
