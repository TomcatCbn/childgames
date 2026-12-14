export type Vec = [number, number];

export interface Pose {
  x: number;
  y: number;
  /** 角度，顺时针为正（SVG 坐标系） */
  rot: number;
  flip?: boolean;
}

export const TAU = Math.PI * 2;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** 对单个顶点施加位姿变换：先翻转 → 再旋转 → 再平移 */
export function transformPoint(v: Vec, pose: Pose): Vec {
  let x = v[0];
  const y = v[1];
  if (pose.flip) x = -x;
  const r = toRad(pose.rot);
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [x * c - y * s + pose.x, x * s + y * c + pose.y];
}

export function transformPolygon(poly: Vec[], pose: Pose): Vec[] {
  return poly.map((v) => transformPoint(v, pose));
}

/** 鞋带公式，返回正面积 */
export function polygonArea(poly: Vec[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

export function centroid(poly: Vec[]): Vec {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const cross = p[0] * q[1] - q[0] * p[1];
    a += cross;
    cx += (p[0] + q[0]) * cross;
    cy += (p[1] + q[1]) * cross;
  }
  a *= 0.5;
  if (Math.abs(a) < 1e-9) {
    const n = poly.length;
    const sx = poly.reduce((s, v) => s + v[0], 0);
    const sy = poly.reduce((s, v) => s + v[1], 0);
    return [sx / n, sy / n];
  }
  return [cx / (6 * a), cy / (6 * a)];
}

/** 把多边形顶点相对质心归零，便于以质心为中心旋转 */
export function recenter(poly: Vec[]): Vec[] {
  const c = centroid(poly);
  return poly.map((v) => [v[0] - c[0], v[1] - c[1]] as Vec);
}

export function quantize(value: number, step: number): number {
  return Math.round(value / step) * step;
}

export function bbox(polys: Vec[][]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of polys) {
    for (const [x, y] of poly) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return { minX, minY, maxX, maxY };
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** 正交多边形是否自相交的粗略检查（关卡校验用） */
export function hasSelfIntersection(poly: Vec[]): boolean {
  const n = poly.length;
  const seg = (i: number): [Vec, Vec] => [poly[i], poly[(i + 1) % n]];
  const cross = (o: Vec, a: Vec, b: Vec) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const inter = (p1: Vec, p2: Vec, p3: Vec, p4: Vec): boolean => {
    const d1 = cross(p3, p4, p1);
    const d2 = cross(p3, p4, p2);
    const d3 = cross(p1, p2, p3);
    const d4 = cross(p1, p2, p4);
    return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
  };
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const [a1, a2] = seg(i);
      const [b1, b2] = seg(j);
      if (inter(a1, a2, b1, b2)) return true;
    }
  }
  return false;
}
