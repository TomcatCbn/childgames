/**
 * 关卡生成器
 * 原理：7 块以「顶点粘合 + 45° 旋转量化」的方式逐块贴到已放置块上，
 * 保证整体连通且无缝隙；外轮廓由 polygon-clipping 布尔并集导出，
 * 因此每一关在数学上必然有解、面积精确等于 16。
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import * as pcm from 'polygon-clipping';

const pc = pcm.default ?? pcm;

const SQ2 = Math.SQRT2;

function polygonArea(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(s) / 2;
}

function centroidOf(poly) {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const cr = p[0] * q[1] - q[0] * p[1];
    a += cr;
    cx += (p[0] + q[0]) * cr;
    cy += (p[1] + q[1]) * cr;
  }
  a *= 0.5;
  return [cx / (6 * a), cy / (6 * a)];
}

function recenter(poly) {
  const [cx, cy] = centroidOf(poly);
  return poly.map(([x, y]) => [x - cx, y - cy]);
}

const tri = (leg) =>
  recenter([
    [0, 0],
    [leg, 0],
    [0, leg],
  ]);

/** 与 games/tangram/engine/pieces.ts 保持一致的 7 块定义 */
const PIECES = [
  { id: 'big-a', poly: tri(2 * SQ2) },
  { id: 'big-b', poly: tri(2 * SQ2) },
  { id: 'med', poly: tri(2) },
  { id: 'small-a', poly: tri(SQ2) },
  { id: 'small-b', poly: tri(SQ2) },
  {
    id: 'square',
    poly: recenter([
      [0, 0],
      [SQ2, 0],
      [SQ2, SQ2],
      [0, SQ2],
    ]),
  },
  {
    id: 'para',
    poly: recenter([
      [0, 0],
      [2, 0],
      [3, 1],
      [1, 1],
    ]),
  },
];

const ROT_STEPS = [0, 45, 90, 135, 180, 225, 270, 315];

function applyPose(poly, pose) {
  const r = (pose.rot * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return poly.map(([px, py]) => {
    const x = pose.flip ? -px : px;
    return [x * c - py * s + pose.x, x * s + py * c + pose.y];
  });
}

function rotateVec([x, y], rot) {
  const r = (rot * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [x * c - y * s, x * s + y * c];
}

function bboxOf(polys) {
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

function toMulti(poly) {
  return [[poly.map(([x, y]) => [x, y])]];
}

/** 凸多边形 SAT 分离轴检测：七巧板 7 块全部为凸多边形，比布尔求交快两个数量级 */
function convexOverlap(A, B) {
  const EPS = 1e-6;
  const test = (poly, other) => {
    for (let i = 0; i < poly.length; i++) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      let ax = -(p2[1] - p1[1]);
      let ay = p2[0] - p1[0];
      const len = Math.hypot(ax, ay);
      if (len < EPS) continue;
      ax /= len;
      ay /= len;
      let minA = Infinity;
      let maxA = -Infinity;
      for (const [x, y] of poly) {
        const d = x * ax + y * ay;
        if (d < minA) minA = d;
        if (d > maxA) maxA = d;
      }
      let minB = Infinity;
      let maxB = -Infinity;
      for (const [x, y] of other) {
        const d = x * ax + y * ay;
        if (d < minB) minB = d;
        if (d > maxB) maxB = d;
      }
      if (maxA <= minB + EPS || maxB <= minA + EPS) return false;
    }
    return true;
  };
  return test(A, B) && test(B, A);
}

function sharedEdgeLength(polyA, polyB) {
  let best = 0;
  for (let i = 0; i < polyA.length; i++) {
    const a1 = polyA[i];
    const a2 = polyA[(i + 1) % polyA.length];
    const aLen = Math.hypot(a2[0] - a1[0], a2[1] - a1[1]);
    if (aLen < 1e-6) continue;
    const dir = [(a2[0] - a1[0]) / aLen, (a2[1] - a1[1]) / aLen];
    for (let j = 0; j < polyB.length; j++) {
      const b1 = polyB[j];
      const b2 = polyB[(j + 1) % polyB.length];
      const bLen = Math.hypot(b2[0] - b1[0], b2[1] - b1[1]);
      if (bLen < 1e-6) continue;
      const dirB = [(b2[0] - b1[0]) / bLen, (b2[1] - b1[1]) / bLen];
      const cross = dir[0] * dirB[1] - dir[1] * dirB[0];
      if (Math.abs(cross) > 1e-6) continue;
      const off = Math.abs((b1[0] - a1[0]) * dir[1] - (b1[1] - a1[1]) * dir[0]);
      if (off > 1e-6) continue;
      const proj = (p) => (p[0] - a1[0]) * dir[0] + (p[1] - a1[1]) * dir[1];
      const s0 = Math.max(0, Math.min(proj(b1), proj(b2)));
      const s1 = Math.min(aLen, Math.max(proj(b1), proj(b2)));
      if (s1 - s0 > best) best = s1 - s0;
    }
  }
  return best;
}

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** 由已放置的块，生成某块所有「顶点粘合」候选位姿 */
function candidatePoses(piece, placedPolys, placedVerts) {
  const out = [];
  const flips = piece.id === 'para' ? [false, true] : [false];
  for (const flip of flips) {
    for (const rot of ROT_STEPS) {
      for (const v of piece.poly) {
        const rv = rotateVec(flip ? [-v[0], v[1]] : v, rot);
        for (const w of placedVerts) {
          out.push({ x: w[0] - rv[0], y: w[1] - rv[1], rot, flip });
        }
      }
    }
  }
  return out;
}

const key = (p) => `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.rot},${p.flip ? 1 : 0}`;

function solve(seed, randomize) {
  const rng = randomize ? mulberry32(seed) : () => 0.5;
  const order = shuffle(PIECES, rng);
  const first = order[0];
  const firstPose = { x: 0, y: 0, rot: ROT_STEPS[Math.floor(rng() * 8)], flip: false };
  const placed = [{ id: first.id, pose: firstPose, poly: applyPose(first.poly, firstPose) }];

  for (let k = 1; k < order.length; k++) {
    const piece = order[k];
    const placedPolys = placed.map((p) => p.poly);
    const verts = placedPolys.flat();
    let cands = candidatePoses(piece, placedPolys, verts)
      .map((pose) => {
        const poly = applyPose(piece.poly, pose);
        let touch = 0;
        for (const q of placedPolys) touch = Math.max(touch, sharedEdgeLength(poly, q));
        return { pose, poly, touch, blocked: placedPolys.some((q) => convexOverlap(poly, q)) };
      })
      .filter((c) => !c.blocked && c.touch > 0.3);
    const seen = new Set();
    cands = cands.filter((c) => {
      const kk = key(c.pose);
      if (seen.has(kk)) return false;
      seen.add(kk);
      return true;
    });
    if (!cands.length) return null;

    // 优先整边贴合：共享边越长越优先，保留 20% 纯随机以维持形状多样性
    cands.sort((a, b) => b.touch - a.touch);
    let pick;
    if (rng() < 0.2) {
      pick = cands[Math.floor(rng() * cands.length)];
    } else {
      const pool = cands.slice(0, Math.min(8, cands.length));
      const weights = pool.map((c) => c.touch * c.touch);
      const total = weights.reduce((s, w) => s + w, 0);
      let t = rng() * total;
      pick = pool[0];
      for (let i = 0; i < pool.length; i++) {
        t -= weights[i];
        if (t <= 0) {
          pick = pool[i];
          break;
        }
      }
    }
    placed.push({ id: piece.id, pose: pick.pose, poly: pick.poly });
  }
  return placed;
}

function outlineOf(placed) {
  let res = null;
  for (const p of placed) {
    const m = toMulti(p.poly);
    res = res ? pc.union(res, m) : m;
  }
  return res;
}

/** 凹角数量：用于评估轮廓复杂度（难度与"好看"程度） */
function signedArea(ring) {
  let s = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    s += a[0] * b[1] - b[0] * a[1];
  }
  return s / 2;
}

function reflexCount(ring) {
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

const NAME_POOL = [
  '风车', '折舟', '双塔', '云峰', '斜帆', '雁行', '石门', '灯罩', '回廊', '星芒',
  '浪脊', '巢穴', '角楼', '飞檐', '弯笛', '沙丘', '鹰喙', '漏斗', '断崖', '楔石',
  '菱窗', '斜塔', '独木', '羽翼', '冰裂', '弓背', '岬角', '浮桥', '棱镜', '鳍影',
  '孤岛', '回旋', '石阶', '钩月', '青崖', '短垣', '斜阳', '纸鸢', '竹节', '檐牙',
];

function normalizeRing(ring) {
  const b = bboxOf([ring]);
  return ring.map(([x, y]) => [round(x - b.minX, 3), round(y - b.minY, 3)]);
}

function round(v, d) {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

function sim(placed) {
  return placed
    .map((p) => `${p.id}@${round(p.pose.x, 2)},${round(p.pose.y, 2)},${p.pose.rot},${p.pose.flip ? 1 : 0}`)
    .sort()
    .join('|');
}

function run(targetCount, seedBase) {
  const results = [];
  const seenShapes = new Set();
  let attempts = 0;
  const maxAttempts = 90000;

  while (results.length < targetCount && attempts < maxAttempts) {
    attempts++;
    const seed = seedBase + attempts * 7919;
    const placed = solve(seed, true);
    if (!placed) continue;

    // union 前先做 bbox 预筛（布尔运算是最贵的一步）
    const pb = bboxOf(placed.map((p) => p.poly));
    if (Math.max(pb.w, pb.h) > 7 || Math.min(pb.w, pb.h) < 1.4) continue;
    if (16 / (pb.w * pb.h) < 0.42) continue;

    let outline;
    try {
      outline = outlineOf(placed);
    } catch {
      continue;
    }
    if (outline.length !== 1) continue; // 要求单连通
    const ring = outline[0][0];
    if (outline[0].length !== 1) continue; // 不允许洞
    if (ring.length < 4 || ring.length > 13) continue;

    const rawBox = bboxOf([ring]);
    const normalized = ring.map(([x, y]) => [round(x - rawBox.minX, 3), round(y - rawBox.minY, 3)]);
    const b = bboxOf([normalized]);
    const area = polygonArea(normalized);
    if (Math.abs(area - 16) > 0.05) continue;
    const fill = area / (b.w * b.h);
    if (fill < 0.52) continue;
    const ratio = b.w / b.h;
    if (ratio < 0.4 || ratio > 2.4) continue;
    const reflex = reflexCount(normalized);
    if (reflex > 6) continue;

    const sig = normalized
      .map(([x, y]) => `${round(x, 1)}:${round(y, 1)}`)
      .sort()
      .join(';');
    if (seenShapes.has(sig)) continue;
    seenShapes.add(sig);

    const difficulty = Math.max(
      1,
      Math.min(5, Math.round(1 + reflex * 0.7 + Math.max(0, normalized.length - 5) * 0.25)),
    );

    results.push({
      name: null,
      difficulty,
      silhouette: normalized.map(([x, y]) => [round(x, 2), round(y, 2)]),
      solutions: placed.map((p) => ({
        piece: p.id,
        x: round(p.pose.x - rawBox.minX, 3),
        y: round(p.pose.y - rawBox.minY, 3),
        rot: p.pose.rot,
        flip: !!p.pose.flip,
      })),
      solSig: sim(placed),
    });
  }
  return { results, attempts };
}

const { results, attempts } = run(150, 20261213);
console.log(`attempts=${attempts} valid=${results.length}`);

/** 复杂度评分：凹角比顶点数更能反映拼合难度 */
function complexity(r) {
  const ring = r.silhouette;
  return reflexCount(ring) * 2.2 + ring.length;
}

// 按复杂度排序后分位分配难度，保证 1–5 档一定存在梯度
const sorted = results.slice().sort((a, b) => complexity(a) - complexity(b));
const b0 = sorted.slice(0, 12);
const b1 = sorted.slice(0, 30);
const used = new Set();
const chosen = [];
const take = (from, n) => {
  for (const r of from) {
    if (chosen.length >= 30 || n <= 0) break;
    if (used.has(r)) continue;
    used.add(r);
    chosen.push(r);
    n--;
  }
};

// 先保底分布：易 → 难各取 6
const bands = [
  sorted.slice(0, 8),
  sorted.slice(4, 16),
  sorted.slice(14, 28),
  sorted.slice(26, 42),
  sorted.slice(40),
];
bands.forEach((band) => take(band, 6));
if (chosen.length < 30) take(sorted, 30 - chosen.length);

chosen.sort((a, b) => complexity(a) - complexity(b));
chosen.forEach((r, i) => {
  r.difficulty = Math.min(5, Math.max(1, Math.floor((i / chosen.length) * 5) + 1));
  r.name = NAME_POOL[i % NAME_POOL.length];
});

const levels = chosen.map((r, i) => {
  // 用轮廓原始平移量修正块坐标：归一化前的 bbox 与归一化后一致，故直接以轮廓首点对齐
  const b = bboxOf([r.silhouette]);
  return {
    id: `tangram-${String(i + 1).padStart(3, '0')}`,
    name: r.name,
    difficulty: r.difficulty,
    silhouette: [r.silhouette],
    solutions: [r.solutions],
    parSteps: 8 + r.difficulty,
    parTimeSec: 60 + r.difficulty * 40,
    bbox: { w: round(b.w, 2), h: round(b.h, 2) },
  };
});

const out = {
  gameId: 'tangram',
  generatedAt: new Date().toISOString(),
  unitNote: '世界坐标为七巧板基准正方形边长=4 的坐标系，轮廓面积恒为 16',
  levels,
};

const target = process.argv[2] ?? 'public/levels/tangram.json';
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, JSON.stringify(out, null, 1), 'utf8');
console.log(`wrote ${levels.length} levels -> ${target}`);
console.log(levels.map((l) => `${l.id} ${l.name} d${l.difficulty} pts=${l.silhouette[0].length}`).join('\n'));
