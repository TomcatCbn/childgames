/** 七巧板几何工具（生成器与校验脚本共用，避免多份实现漂移） */
export const SQ2 = Math.SQRT2;

const tri = (leg) => {
  const c = leg / 3;
  return [
    [-c, -c],
    [leg - c, -c],
    [-c, leg - c],
  ];
};

const square = (() => {
  const h = SQ2 / 2;
  return [
    [-h, -h],
    [h, -h],
    [h, h],
    [-h, h],
  ];
})();

const para = (() => {
  const cx = 1.5;
  const cy = 0.5;
  return [
    [0 - cx, 0 - cy],
    [2 - cx, 0 - cy],
    [3 - cx, 1 - cy],
    [1 - cx, 1 - cy],
  ];
})();

/** 7 块局部顶点（质心为原点），世界单位：基准正方形边长 = 4 */
export const PIECE_POLY = {
  'big-a': tri(2 * SQ2),
  'big-b': tri(2 * SQ2),
  med: tri(2),
  'small-a': tri(SQ2),
  'small-b': tri(SQ2),
  square,
  para,
};

export const PIECE_AREA = {
  'big-a': 4,
  'big-b': 4,
  med: 2,
  'small-a': 1,
  'small-b': 1,
  square: 2,
  para: 2,
};

export function applyPose(poly, pose) {
  const r = (pose.rot * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return poly.map(([px, py]) => {
    const x = pose.flip ? -px : px;
    return [x * c - py * s + pose.x, x * s + py * c + pose.y];
  });
}

export function polyArea(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

export function signedArea(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

export function bboxOf(polys) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const poly of polys)
    for (const [x, y] of poly) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

/** 两个凸多边形是否真正重叠（仅接触边界不算）。
 *  容差 2e-3：关卡 JSON 的块位姿保留 3 位小数，贴合边会有 ~1e-3 的舍入误差，
 *  在 4 单位坐标系下约等于屏幕 0.3px，对玩法无影响。 */
export function convexOverlap(A, B) {
  const EPS = 2e-3;
  const sets = [
    [A, B],
    [B, A],
  ];
  for (const [poly, other] of sets) {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      let ax = -(p2[1] - p1[1]);
      let ay = p2[0] - p1[0];
      const len = Math.hypot(ax, ay);
      if (len < 1e-9) continue;
      ax /= len;
      ay /= len;
      let minA = Infinity;
      let maxA = -Infinity;
      for (const p of poly) {
        const d = p[0] * ax + p[1] * ay;
        if (d < minA) minA = d;
        if (d > maxA) maxA = d;
      }
      let minB = Infinity;
      let maxB = -Infinity;
      for (const p of other) {
        const d = p[0] * ax + p[1] * ay;
        if (d < minB) minB = d;
        if (d > maxB) maxB = d;
      }
      if (maxA <= minB + EPS || maxB <= minA + EPS) return false;
    }
  }
  return true;
}

export function segIntersect(p1, p2, p3, p4) {
  const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = d(p3, p4, p1);
  const d2 = d(p3, p4, p2);
  const d3 = d(p1, p2, p3);
  const d4 = d(p1, p2, p4);
  return d1 * d2 < -1e-12 && d3 * d4 < -1e-12;
}

export function selfIntersects(poly) {
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segIntersect(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n])) return true;
    }
  }
  return false;
}

export function pointInPoly(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function distToSeg(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  let t = len === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

export function nearBoundary(pt, poly, eps = 0.02) {
  for (let i = 0; i < poly.length; i++) {
    if (distToSeg(pt, poly[i], poly[(i + 1) % poly.length]) < eps) return true;
  }
  return false;
}

export function reflexCount(ring) {
  const sign = signedArea(ring) > 0 ? 1 : -1;
  let n = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[(i - 1 + ring.length) % ring.length];
    const b = ring[i];
    const c = ring[(i + 1) % ring.length];
    const v1 = [b[0] - a[0], b[1] - a[1]];
    const v2 = [c[0] - b[0], c[1] - b[1]];
    const cr = (v1[0] * v2[1] - v1[1] * v2[0]) * sign;
    if (cr < -1e-6) n++;
  }
  return n;
}
