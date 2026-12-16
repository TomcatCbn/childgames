import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { EMOTION_LEVELS } from './content';

const EmotionGame = lazy(() => import('./EmotionGame').then((m) => ({ default: m.EmotionGame })));

/** 大厅缩略图：一张开心的脸和一张难过的脸 */
function Preview({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
      <circle cx="40" cy="40" r="26" fill="#fde68a" stroke="#f59e0b" strokeWidth="4" />
      <circle cx="31" cy="34" r="3" fill="#78350f" />
      <circle cx="49" cy="34" r="3" fill="#78350f" />
      <path d="M28 46 Q40 60 52 46" fill="none" stroke="#78350f" strokeWidth="4" strokeLinecap="round" />
      <circle cx="22" cy="44" r="4" fill="#fb7185" opacity="0.5" />
      <circle cx="58" cy="44" r="4" fill="#fb7185" opacity="0.5" />

      <circle cx="84" cy="44" r="22" fill="#bfdbfe" stroke="#3b82f6" strokeWidth="4" />
      <circle cx="77" cy="40" r="2.6" fill="#1e3a8a" />
      <circle cx="91" cy="40" r="2.6" fill="#1e3a8a" />
      <path d="M76 55 Q84 47 92 55" fill="none" stroke="#1e3a8a" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M78 45 Q76 50 78 52 Q80 50 78 45 Z" fill="#60a5fa" />
    </svg>
  );
}

function useEmotionLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      EMOTION_LEVELS.map((l) => ({
        id: l.id,
        name: l.name,
        difficulty: l.difficulty,
        tip: l.tip,
        detail: `${l.rounds.length} 题 · ${l.rounds.some((r) => r.choices) ? '认心情 + 想办法' : '认心情'}`,
        parSteps: l.rounds.length,
        parTimeSec: l.parTimeSec,
      })),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'emotion',
  slug: 'emotion',
  title: { zh: '心情小管家', en: 'Feelings Helper' },
  description: {
    zh: '看情境图，猜猜他/她现在是什么心情；再想一想，如果是你会怎么做，才能让心里好受一点。',
    en: 'Guess how the character feels from the story, then pick a kind way to help.',
  },
  accent: 'accent',
  order: 14,
  tags: [
    { zh: '情绪', en: 'Feelings' },
    { zh: '社会', en: 'Social' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: useEmotionLevels,
  Component: EmotionGame,
};
export default manifest;
