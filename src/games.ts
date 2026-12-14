import type { GameManifest } from '@sdk/types';

/**
 * 游戏注册表：目录扫描，新增 games/<id>/manifest.tsx 即自动出现在大厅，
 * 平台层不需要任何改动。
 */
const modules = import.meta.glob('../games/*/manifest.tsx', { eager: true }) as Record<
  string,
  { default: GameManifest }
>;

export const GAMES: GameManifest[] = Object.values(modules)
  .map((m) => m.default)
  .filter(Boolean)
  .sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.id.localeCompare(b.id));

export function findGame(id: string): GameManifest | undefined {
  return GAMES.find((g) => g.id === id || g.slug === id);
}
