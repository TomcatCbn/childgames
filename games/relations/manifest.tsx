import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { REL_LEVELS } from './content';

const RelationsGame = lazy(() =>
  import('./RelationsGame').then((m) => ({ default: m.RelationsGame })),
);

/** 大厅缩略图：小兔子和胡萝卜两张图卡，中间连一条线 */
function Preview({ className }: { className?: string }) {
  const emoji = "font-family: 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
      <rect x="8" y="14" width="40" height="52" rx="12" fill="#ffffff" stroke="#a78bfa" strokeWidth="2.5" />
      <text x="28" y="49" textAnchor="middle" fontSize="26" style={{ fontFamily: emoji }}>
        🐰
      </text>
      <rect x="72" y="14" width="40" height="52" rx="12" fill="#ffffff" stroke="#a78bfa" strokeWidth="2.5" />
      <text x="92" y="49" textAnchor="middle" fontSize="26" style={{ fontFamily: emoji }}>
        🥕
      </text>
      <path d="M50 40 H70" stroke="#f59e0b" strokeWidth="3" strokeDasharray="4 4" strokeLinecap="round" />
      <circle cx="60" cy="40" r="7" fill="#ec4899" />
      <path
        d="M60 44 C56 40 56 36 60 37 C64 36 64 40 60 44 Z"
        fill="#ffffff"
      />
    </svg>
  );
}

function useRelationsLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      REL_LEVELS.map((l) => {
        const first = l.rounds[0];
        const detail =
          l.mode === 'pair' && first.kind === 'pair'
            ? `${first.pairs.length} 对 · ${first.pairs.length * 2} 张卡片`
            : l.mode === 'odd'
              ? `${l.rounds.length} 题 · 找不同类`
              : `${l.rounds.length} 题 · 配对 + 分类`;
        return {
          id: l.id,
          name: l.name,
          difficulty: l.difficulty,
          tip: l.tip,
          detail,
          parSteps: l.rounds.length,
          parTimeSec: l.parTimeSec,
        };
      }),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'relations',
  slug: 'relations',
  title: { zh: '谁和谁一对', en: 'Who Goes Together' },
  description: {
    zh: '把有关系的两张图卡配成一对（兔子和胡萝卜、钥匙和锁），再找出一伙里不属于的那一张。点一点，说一说为什么。',
    en: 'Pair cards that go together, then pick the one that does not belong to the group.',
  },
  accent: 'secondary',
  order: 13,
  tags: [
    { zh: '联想', en: 'Association' },
    { zh: '分类', en: 'Classifying' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: useRelationsLevels,
  Component: RelationsGame,
};
export default manifest;
