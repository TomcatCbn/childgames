import type { Pose, Vec } from '@sdk/geometry2d';
import type { PieceId } from './pieces';

export interface SolutionEntry extends Pose {
  piece: PieceId;
}

export interface LevelDef {
  id: string;
  name: string;
  difficulty: number;
  /**
   * 本关用到的积木子集（缺省 = 全部 7 块）。
   * 给小朋友的入门关只发 2–3 块：托盘更空、块更大、不用想配色。
   */
  pieces?: PieceId[];
  /** 一句话说明这一关要拼什么 */
  tip?: string;
  /** 轮廓（可能多块连通域），世界坐标系，面积 = 本关积木面积之和（7 块时为 16） */
  silhouette: Vec[][];
  /** 至少一个合法解法，用于提示与校验 */
  solutions: SolutionEntry[][];
  parSteps: number;
  parTimeSec: number;
}

interface PackFile {
  gameId: string;
  levels: LevelDef[];
}

const CACHE = new Map<string, Promise<LevelDef[]>>();

export function loadLevels(gameId: string): Promise<LevelDef[]> {
  const hit = CACHE.get(gameId);
  if (hit) return hit;
  const p = fetch(`/levels/${gameId}.json`, { cache: 'no-cache' })
    .then((r) => (r.ok ? (r.json() as Promise<PackFile>) : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((pack) => pack.levels)
    .catch(() => [] as LevelDef[]);
  CACHE.set(gameId, p);
  return p;
}

export function levelBounds(level: LevelDef) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of level.silhouette)
    for (const [x, y] of poly) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

const ALL_PIECE_IDS: PieceId[] = ['big-a', 'big-b', 'med', 'small-a', 'small-b', 'square', 'para'];

/** 本关实际发放的积木 id 列表（保持 PIECES 的固定顺序，托盘布局才稳定） */
export function levelPieces(level: LevelDef): PieceId[] {
  if (!level.pieces?.length) return ALL_PIECE_IDS;
  const set = new Set(level.pieces);
  return ALL_PIECE_IDS.filter((id) => set.has(id));
}

/** 星级：提示与超时扣星，保底 1 星 */
export function computeStars(opts: {
  hints: number;
  steps: number;
  seconds: number;
  parSteps: number;
  parTimeSec: number;
}): number {
  let stars = 3;
  if (opts.hints > 0) stars -= 1;
  if (opts.steps > opts.parSteps * 1.4) stars -= 1;
  if (opts.seconds > opts.parTimeSec * 1.6) stars -= 1;
  return Math.max(1, Math.min(3, stars));
}
