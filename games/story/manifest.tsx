import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { STORY_LEVELS } from './stories';

const StoryGame = lazy(() => import('./StoryGame').then((m) => ({ default: m.StoryGame })));

/** 大厅缩略图：三张排好顺序的小图卡 */
function Preview({ className }: { className?: string }) {
  const emoji = "font-family: 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif";
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
      <rect x="4" y="16" width="32" height="46" rx="9" fill="#ffffff" opacity="0.9" />
      <text x="20" y="47" textAnchor="middle" fontSize="20" style={{ fontFamily: emoji }}>
        🥚
      </text>
      <rect x="42" y="16" width="32" height="46" rx="9" fill="#ffffff" opacity="0.9" />
      <text x="58" y="47" textAnchor="middle" fontSize="20" style={{ fontFamily: emoji }}>
        🐣
      </text>
      <rect x="80" y="16" width="32" height="46" rx="9" fill="#fef3c7" stroke="#f59e0b" strokeWidth="2" />
      <text x="96" y="47" textAnchor="middle" fontSize="20" style={{ fontFamily: emoji }}>
        🐔
      </text>
    </svg>
  );
}

function useStoryLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      STORY_LEVELS.map((l) => ({
        id: l.id,
        name: l.name,
        difficulty: l.difficulty,
        tip: l.tip,
        detail: `${l.panels.length} 张图卡`,
        parSteps: l.panels.length,
        parTimeSec: l.parTimeSec,
      })),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'story',
  slug: 'story',
  title: { zh: '故事接龙', en: 'Story Sequence' },
  description: {
    zh: '把打乱的图卡按先后的顺序排成一个故事。3–5 张图卡，排对了会读出故事句子，再讲给身边的大人听。',
    en: 'Put the shuffled picture cards in story order. When the order is right, read the story aloud.',
  },
  accent: 'primary',
  order: 7,
  tags: [
    { zh: '讲述', en: 'Storytelling' },
    { zh: '顺序', en: 'Sequence' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: useStoryLevels,
  Component: StoryGame,
};
export default manifest;
