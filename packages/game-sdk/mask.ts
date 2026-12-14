import type { Vec } from './geometry2d';

export interface MaskBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** 判定用的栅格分辨率，160 在精度与开销间平衡（一次判定约 2–4ms） */
export const MASK_SIZE = 160;

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;

function getCtx(): CanvasRenderingContext2D | null {
  if (ctx) return ctx;
  if (typeof document === 'undefined') return null;
  canvas = document.createElement('canvas');
  canvas.width = MASK_SIZE;
  canvas.height = MASK_SIZE;
  ctx = canvas.getContext('2d', { willReadFrequently: true });
  return ctx;
}

/** 等比映射到正方形画布 */
function project(v: Vec, b: MaskBounds): Vec {
  const w = b.maxX - b.minX || 1;
  const h = b.maxY - b.minY || 1;
  const span = Math.max(w, h);
  const ox = b.minX - (span - w) / 2;
  const oy = b.minY - (span - h) / 2;
  const pad = span * 0.02;
  const scale = (MASK_SIZE - 2) / (span + pad * 2);
  return [(v[0] - ox + pad) * scale + 1, (v[1] - oy + pad) * scale + 1];
}

/** 把一组多边形栅格化为 0/1 掩膜 */
export function rasterize(polys: Vec[][], bounds: MaskBounds): Uint8Array {
  const out = new Uint8Array(MASK_SIZE * MASK_SIZE);
  const c = getCtx();
  if (!c) return out;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, MASK_SIZE, MASK_SIZE);
  c.fillStyle = '#000';
  c.fillRect(0, 0, MASK_SIZE, MASK_SIZE);
  c.fillStyle = '#fff';
  c.beginPath();
  for (const poly of polys) {
    if (poly.length < 3) continue;
    const p0 = project(poly[0], bounds);
    c.moveTo(p0[0], p0[1]);
    for (let i = 1; i < poly.length; i++) {
      const p = project(poly[i], bounds);
      c.lineTo(p[0], p[1]);
    }
    c.closePath();
  }
  c.fill();
  const data = c.getImageData(0, 0, MASK_SIZE, MASK_SIZE).data;
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4] > 127 ? 1 : 0;
  return out;
}

export function maskIoU(a: Uint8Array, b: Uint8Array): number {
  let inter = 0;
  let union = 0;
  for (let i = 0; i < a.length; i++) {
    const av = a[i];
    const bv = b[i];
    if (av && bv) inter++;
    if (av || bv) union++;
  }
  return union === 0 ? 1 : inter / union;
}

/** 掩膜覆盖率：块落进目标轮廓的比例（用于"放对了几块"的反馈） */
export function coverage(inner: Uint8Array, outer: Uint8Array): number {
  let hit = 0;
  let total = 0;
  for (let i = 0; i < inner.length; i++) {
    if (inner[i]) {
      total++;
      if (outer[i]) hit++;
    }
  }
  return total === 0 ? 0 : hit / total;
}
