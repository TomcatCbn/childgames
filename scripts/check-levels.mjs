/**
 * 关卡校验：确保每关轮廓面积正确、无自交、且给出的解法确实能填满轮廓。
 * 任一失败以非零退出码结束，可直接用于 CI / npm run check:levels。
 */
import { readFileSync } from 'node:fs';
import {
  PIECE_POLY,
  PIECE_AREA,
  applyPose,
  polyArea,
  convexOverlap,
  selfIntersects,
  pointInPoly,
  nearBoundary,
  bboxOf,
} from './geom.mjs';

const file = process.argv[2] ?? 'public/levels/tangram.json';
const pack = JSON.parse(readFileSync(file, 'utf8'));

let failures = 0;
const lines = [];
const debugLevel = process.env.DEBUG_LEVEL;

for (const level of pack.levels) {
  const problems = [];
  const outline = level.silhouette;
  // 简单关卡只发块子集，面积随之为子集面积和；缺省（无 pieces）= 全部 7 块 = 16
  const ids = level.pieces?.length ? level.pieces : null;
  const targetArea = ids
    ? ids.reduce((acc, id) => acc + (PIECE_AREA[id] ?? NaN), 0)
    : 16;

  for (const [i, ring] of outline.entries()) {
    const a = polyArea(ring);
    if (Math.abs(a - targetArea) > 0.05)
      problems.push(`轮廓#${i} 面积 ${a.toFixed(3)} ≠ ${targetArea}`);
    if (selfIntersects(ring)) problems.push(`轮廓#${i} 自交`);
  }

  const sol = level.solutions?.[0];
  const want = ids ? ids.length : 7;
  if (!sol || sol.length !== want) {
    problems.push(`解法块数 ${sol?.length ?? 0} ≠ ${want}`);
  } else {
    const placed = sol.map((s) => ({ id: s.piece, poly: applyPose(PIECE_POLY[s.piece], s) }));
    if (debugLevel === level.id) {
      console.log('DEBUG', JSON.stringify(placed));
    }

    const sum = sol.reduce((acc, s) => acc + PIECE_AREA[s.piece], 0);
    if (Math.abs(sum - targetArea) > 1e-9) problems.push(`解法面积和 ${sum} ≠ ${targetArea}`);

    if (ids) {
      const used = new Set(sol.map((s) => s.piece));
      for (const id of ids) if (!used.has(id)) problems.push(`解法缺少本关积木 ${id}`);
      for (const id of used) if (!ids.includes(id)) problems.push(`解法用了未发放积木 ${id}`);
    }

    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const ov = convexOverlap(placed[i].poly, placed[j].poly);
        if (debugLevel === level.id && ov) console.log('OVERLAP', placed[i].id, placed[j].id);
        if (ov) problems.push(`解法块重叠 ${placed[i].id} × ${placed[j].id}`);
      }
    }

    for (const p of placed) {
      const outside = p.poly.filter(
        (v) => !outline.some((ring) => pointInPoly(v, ring) || nearBoundary(v, ring)),
      );
      if (outside.length) problems.push(`解法块 ${p.id} 有 ${outside.length} 个顶点在轮廓外`);
    }
  }

  if (problems.length) failures++;
  lines.push(`${level.id} ${level.name} d${level.difficulty} ${problems.length ? '✗ ' + problems.join('; ') : '✓'}`);
}

console.log(lines.join('\n'));
console.log(`\n${pack.levels.length - failures}/${pack.levels.length} 通过`);
process.exit(failures ? 1 : 0);
