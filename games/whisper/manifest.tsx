import { lazy, useMemo } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { WHISPER_LEVELS } from './content';

const WhisperGame = lazy(() => import('./WhisperGame').then((m) => ({ default: m.WhisperGame })));

/** 大厅缩略图：三张顺序卡（🍎 → 🐰 → ⭐）+ 一只在传话的小兔 */
function Preview({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
      <rect x="6" y="18" width="30" height="40" rx="9" fill="#ffffff" opacity="0.9" />
      <text x="21" y="46" textAnchor="middle" fontSize="19">
        🍎
      </text>
      <rect x="45" y="18" width="30" height="40" rx="9" fill="#ffffff" opacity="0.9" />
      <text x="60" y="46" textAnchor="middle" fontSize="19">
        🐰
      </text>
      <rect x="84" y="18" width="30" height="40" rx="9" fill="#fef3c7" stroke="#f59e0b" strokeWidth="2" />
      <text x="99" y="46" textAnchor="middle" fontSize="19">
        ⭐
      </text>
    </svg>
  );
}

function useWhisperLevels() {
  const levels = useMemo<LevelMeta[]>(
    () =>
      WHISPER_LEVELS.map((l) => ({
        id: l.id,
        name: l.name,
        difficulty: l.difficulty,
        tip: l.tip,
        detail: `${l.len} 个 · ${l.reveal === 'together' ? '一起看' : '一个传一个'}`,
        parSteps: l.len * l.rounds,
        parTimeSec: l.parTimeSec,
      })),
    [],
  );
  return { levels, loading: false };
}

const manifest: GameManifest = {
  id: 'whisper',
  slug: 'whisper',
  title: { zh: '悄悄话传声筒', en: 'Whisper Chain' },
  description: {
    zh: '小兔要把一串图案按顺序悄悄传给小熊。记住先看到什么、后看到什么，再按顺序点出来——练的是顺序记忆。',
    en: 'Remember the order of the picture message and pass it on in the exact same order.',
  },
  accent: 'accent',
  order: 6,
  tags: [
    { zh: '记忆', en: 'Memory' },
    { zh: '顺序', en: 'Sequence' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: useWhisperLevels,
  Component: WhisperGame,
};
export default manifest;
