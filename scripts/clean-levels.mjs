/**
 * 关卡数据后处理：清理轮廓里的退化点（重复点、共线点）。
 * 几何完全等价，只让 SVG 路径更干净，不改变面积与解法。
 */
import { readFileSync, writeFileSync } from 'node:fs';

const file = process.argv[2] ?? 'public/levels/tangram.json';
const pack = JSON.parse(readFileSync(file, 'utf8'));

const eq = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;

function dedupe(ring) {
  const out = [];
  for (const p of ring) {
    if (!out.length || !eq(out[out.length - 1], p)) out.push(p);
  }
  if (out.length > 1 && eq(out[0], out[out.length - 1])) out.pop();
  return out;
}

function dropCollinear(ring) {
  const out = [...ring];
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length];
      const b = out[i];
      const c = out[(i + 1) % out.length];
      const cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      const sameDir = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > 0;
      if (Math.abs(cr) < 1e-6 && sameDir) {
        out.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return out;
}

let before = 0;
let after = 0;
for (const level of pack.levels) {
  level.silhouette = level.silhouette.map((ring) => {
    before += ring.length;
    const cleaned = dropCollinear(dedupe(ring));
    after += cleaned.length;
    return cleaned;
  });
}

writeFileSync(file, JSON.stringify(pack, null, 1), 'utf8');
console.log(`轮廓顶点 ${before} → ${after}，已写回 ${file}`);
