import { lazy, useEffect, useState } from 'react';
import type { GameManifest, LevelMeta } from '@sdk/types';
import { loadLevels } from './engine/level';
import { PIECES } from './engine/pieces';

const TangramGame = lazy(() => import('./TangramGame').then((m) => ({ default: m.TangramGame })));

function Preview({ className }: { className?: string }) {
  const s = 'rgba(255,255,255,.75)';
  return (
    <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
      <g strokeLinejoin="round" strokeWidth="1.4">
        <polygon points="8,8 42,8 25,25" fill={PIECES[0].color} stroke={s} />
        <polygon points="48,8 82,8 65,25" fill={PIECES[1].color} stroke={s} />
        <polygon points="8,44 42,44 25,27" fill={PIECES[2].color} stroke={s} />
        <polygon points="48,44 70,44 59,55" fill={PIECES[3].color} stroke={s} />
        <polygon points="76,44 98,44 87,55" fill={PIECES[4].color} stroke={s} />
        <polygon points="88,12 102,12 102,26 88,26" fill={PIECES[5].color} stroke={s} />
        <polygon points="10,58 46,58 56,70 20,70" fill={PIECES[6].color} stroke={s} />
      </g>
    </svg>
  );
}

function useTangramLevels() {
  const [levels, setLevels] = useState<LevelMeta[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    loadLevels('tangram').then((list) => {
      if (!alive) return;
      setLevels(
        list.map((l) => ({
          id: l.id,
          name: l.name,
          difficulty: l.difficulty,
          pieces: l.pieces,
          tip: l.tip,
          parSteps: l.parSteps,
          parTimeSec: l.parTimeSec,
        })),
      );
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);
  return { levels, loading };
}

const manifest: GameManifest = {
  id: 'tangram',
  slug: 'tangram',
  title: { zh: '七巧板', en: 'Tangram' },
  description: {
    zh: '七块几何，拼出千百种剪影。拖拽、旋转、翻转，把剪影填满。',
    en: 'Seven pieces, endless silhouettes. Drag, rotate, flip, fill the shape.',
  },
  accent: 'primary',
  order: 1,
  tags: [
    { zh: '拼图', en: 'Puzzle' },
    { zh: '休闲', en: 'Casual' },
    { zh: '单人', en: 'Solo' },
  ],
  kind: 'single',
  hasLevels: true,
  Preview,
  useLevels: useTangramLevels,
  Component: TangramGame,
};
export default manifest;
