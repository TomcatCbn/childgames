import { polygonArea, recenter, type Vec } from '@sdk/geometry2d';

export type PieceId = 'big-a' | 'big-b' | 'med' | 'small-a' | 'small-b' | 'square' | 'para';

export interface PieceDef {
  id: PieceId;
  name: string;
  /** 面积（世界单位，七块合计为 16） */
  area: number;
  /** 局部顶点，已按质心归零 */
  poly: Vec[];
  color: string;
  /** 局部最远顶点距离，用于命中区扩展 */
  radius: number;
}

const SQ2 = Math.SQRT2;

function rightTriangle(leg: number): Vec[] {
  return recenter([
    [0, 0],
    [leg, 0],
    [0, leg],
  ]);
}

function radiusOf(poly: Vec[]): number {
  return Math.max(...poly.map(([x, y]) => Math.hypot(x, y)));
}

function build(id: PieceId, name: string, poly: Vec[], color: string): PieceDef {
  return { id, name, area: polygonArea(poly), poly, color, radius: radiusOf(poly) };
}

/**
 * 标准七巧板，基准正方形边长 4（面积 16）。
 * 块面积：大三角 4 / 中三角 2 / 小三角 1 / 正方形 2 / 平行四边形 2。
 */
export const PIECES: PieceDef[] = [
  build('big-a', '大三角 A', rightTriangle(2 * SQ2), '#EC4899'),
  build('big-b', '大三角 B', rightTriangle(2 * SQ2), '#8B5CF6'),
  build('med', '中三角', rightTriangle(2), '#F59E0B'),
  build('small-a', '小三角 A', rightTriangle(SQ2), '#38BDF8'),
  build('small-b', '小三角 B', rightTriangle(SQ2), '#34D399'),
  build(
    'square',
    '正方形',
    recenter([
      [0, 0],
      [SQ2, 0],
      [SQ2, SQ2],
      [0, SQ2],
    ]),
    '#6366F1',
  ),
  build(
    'para',
    '平行四边形',
    recenter([
      [0, 0],
      [2, 0],
      [3, 1],
      [1, 1],
    ]),
    '#FB7185',
  ),
];

export const PIECE_MAP = new Map<PieceId, PieceDef>(PIECES.map((p) => [p.id, p]));

export function pieceById(id: PieceId): PieceDef {
  const p = PIECE_MAP.get(id);
  if (!p) throw new Error(`unknown piece ${id}`);
  return p;
}

export const TOTAL_AREA = PIECES.reduce((s, p) => s + p.area, 0);
