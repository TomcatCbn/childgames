import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { RULE_LABEL, SORT_LEVELS } from './levels';
import { ShapeArt } from './symbols';

const SortHomeGame = lazy(() => import('./SortHomeGame').then((m) => ({ default: m.SortHomeGame })));

/** 大厅缩略图：一张红色圆形卡 → 箭头 → 写着圆形的家。坐标手算，单 viewBox，不用百分比高度 */
function Preview({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
      <rect x="6" y="14" width="42" height="52" rx="11" fill="#ffffff" opacity="0.88" />
      <g transform="translate(15,26) scale(0.25)">
        <ShapeArt shape="circle" color="red" plain />
      </g>
      <path
        d="M54 40 H68 M62 33 L69 40 L62 47"
        fill="none"
        stroke="#8b5cf6"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="74" y="12" width="40" height="56" rx="11" fill="#ede9fe" />
      <rect
        x="74"
        y="12"
        width="40"
        height="56"
        rx="11"
        fill="none"
        stroke="#c4b5fd"
        strokeWidth="2.5"
      />
      <g transform="translate(83,20) scale(0.22)">
        <ShapeArt shape="circle" plain />
      </g>
      <rect x="84" y="52" width="20" height="5" rx="2.5" fill="#a78bfa" />
    </svg>
  );
}

function useSortLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      SORT_LEVELS.map((l) => ({
        id: l.id,
        name: l.name,
        difficulty: l.difficulty,
        tip: l.tip,
        detail: `${RULE_LABEL[l.rule]} · ${l.cards.length} 张`,
        parSteps: l.cards.length,
        parTimeSec: l.parTimeSec,
      })),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'sort-home',
  slug: 'sort-home',
  title: { zh: '图形宝宝找家', en: 'Shape Homes' },
  description: {
    zh: '点一个图形宝宝，再点它的家。中班按形状或颜色分一分，大班要颜色和形状两个都对。',
    en: 'Tap a shape baby, then tap its home. Sort by one feature, or by color and shape together.',
  },
  accent: 'primary',
  order: 3,
  tags: [
    { zh: '分类', en: 'Sorting' },
    { zh: '科学', en: 'Science' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: useSortLevels,
  Component: SortHomeGame,
};
export default manifest;
