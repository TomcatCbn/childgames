import { PIECE_MAP, type PieceDef, type PieceId } from './pieces';
import { dist, quantize, transformPoint, type Pose, type Vec } from '@sdk/geometry2d';

export { pieceById } from './pieces';

export const ROT_STEP = 45;
export const SNAP_DIST = 0.55;
export const GRID = 0.25;

/** 已放置块的全部顶点，作为吸附锚点 */
export function collectAnchors(polys: Vec[][]): Vec[] {
  const out: Vec[] = [];
  for (const poly of polys) for (const v of poly) out.push(v);
  return out;
}

export interface SnapResult {
  pose: Pose;
  snapped: boolean;
}

/**
 * 落位吸附：
 * 1) 旋转量化到 45°（七巧板所有内角都是 45 的倍数，15/30 这类角度永远拼不上）；
 * 2) 顶点优先吸附到最近锚点（另一块的顶点或轮廓顶点），实现"咔哒"手感；
 * 3) 无锚点可吸附时回落到 0.25 网格。
 */
export function snapPose(piece: PieceDef, pose: Pose, anchors: Vec[]): SnapResult {
  const rot = ((quantize(pose.rot, ROT_STEP) % 360) + 360) % 360;
  const base: Pose = { ...pose, rot };

  const verts = piece.poly.map((v) => transformPoint(v, base));
  let best: { dx: number; dy: number; d: number } | null = null;

  for (const v of verts) {
    for (const a of anchors) {
      const d = dist(v, a);
      if (d < SNAP_DIST && (!best || d < best.d)) {
        best = { dx: a[0] - v[0], dy: a[1] - v[1], d };
      }
    }
  }

  if (best) {
    return {
      pose: { ...base, x: base.x + best.dx, y: base.y + best.dy },
      snapped: true,
    };
  }

  return {
    pose: { ...base, x: quantize(base.x, GRID), y: quantize(base.y, GRID) },
    snapped: false,
  };
}

/** 键盘步进 */
export function nudgePose(pose: Pose, dx: number, dy: number): Pose {
  return { ...pose, x: pose.x + dx, y: pose.y + dy };
}

/**
 * 两个方向之间的夹角增量（单位：度），归一化到 (-180, 180]。
 * 用于双指旋转：避免 atan2 跨 ±180 时产生 359° 的假跳变。
 */
export function angleDelta(fromRad: number, toRad: number): number {
  const raw = ((toRad - fromRad) * 180) / Math.PI;
  return (((raw + 180) % 360) + 360) % 360 - 180;
}

export function rotatePose(pieceId: PieceId, pose: Pose, delta: number): Pose {
  return { ...pose, rot: (((pose.rot + delta) % 360) + 360) % 360 };
}

export function flipPose(pieceId: PieceId, pose: Pose): Pose {
  if (pieceId !== 'para') return pose;
  return { ...pose, flip: !pose.flip };
}
