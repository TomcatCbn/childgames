/**
 * 小朋友关卡生成器（2–3 块）
 *
 * 与原生成器（gen-levels.mjs，固定 7 块）的区别：
 * - 每关只发一个块子集（level.pieces），面积之和就是轮廓面积，不再是恒定的 16；
 * - 摆放方式同样是「顶点粘合 + 45° 量化 + 不重叠」，所以必然有解、无缝隙；
 * - 候选形状按「像不像一个小朋友认得出的图形」打分：顶点少、凹角少、落在 0.5 网格、
 *   长宽比规整、填充率高——分数高的先输出。
 *
 * 用法：node scripts/gen-easy-levels.mjs > shots/easy-candidates.json
 */
import * as pcm from 'polygon-clipping';
import {
  PIECE_POLY,
  PIECE_AREA,
  applyPose,
  polyArea,
  convexOverlap,
  bboxOf,
  reflexCount,
} from './geom.mjs';

const pc = pcm.default ?? pcm;
const ROT_STEPS = [0, 45, 90, 135, 180, 225, 270, 315];
const round = (v, d = 3) => {
  const f = 10 ** d;
  return Math.round(v * f) / f;
};

function rotateVec([x, y], rot) {
  const r = (rot * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [x * c - y * s, x * s + y * c];
}

function sharedEdgeLength(A, B) {
  let best = 0;
  for (let i = 0; i < A.length; i++) {
    const a1 = A[i];
    const a2 = A[(i + 1) % A.length];
    const aLen = Math.hypot(a2[0] - a1[0], a2[1] - a1[1]);
    if (aLen < 1e-6) continue;
    const dir = [(a2[0] - a1[0]) / aLen, (a2[1] - a1[1]) / aLen];
    for (let j = 0; j < B.length; j++) {
      const b1 = B[j];
      const b2 = B[(j + 1) % B.length];
      const bLen = Math.hypot(b2[0] - b1[0], b2[1] - b1[1]);
      if (bLen < 1e-6) continue;
      const dirB = [(b2[0] - b1[0]) / bLen, (b2[1] - b1[1]) / bLen];
      if (Math.abs(dir[0] * dirB[1] - dir[1] * dirB[0]) > 1e-6) continue;
      if (Math.abs((b1[0] - a1[0]) * dir[1] - (b1[1] - a1[1]) * dir[0]) > 1e-6) continue;
      const proj = (p) => (p[0] - a1[0]) * dir[0] + (p[1] - a1[1]) * dir[1];
      const s0 = Math.max(0, Math.min(proj(b1), proj(b2)));
      const s1 = Math.min(aLen, Math.max(proj(b1), proj(b2)));
      if (s1 - s0 > best) best = s1 - s0;
    }
  }
  return best;
}

/** 块 id 为 para 时允许翻面（平行四边形），其余保持单面 */
function flipsFor(id) {
  return id === 'para' ? [false, true] : [false];
}

/** 某块贴到已放置块的候选位姿：自身顶点 ↔ 已放置顶点 */
function candidates(id, placedPolys) {
  const poly = PIECE_POLY[id];
  const out = [];
  const seen = new Set();
  for (const flip of flipsFor(id)) {
    const local = flip ? poly.map(([x, y]) => [-x, y]) : poly;
    for (const rot of ROT_STEPS) {
      const rotated = local.map((v) => rotateVec(v, rot));
      for (const rv of rotated) {
        for (const q of placedPolys) {
          for (const w of q) {
            const pose = { x: w[0] - rv[0], y: w[1] - rv[1], rot, flip };
            const k = `${round(pose.x, 3)},${round(pose.y, 3)},${rot},${flip}`;
            if (seen.has(k)) continue;
            seen.add(k);
            out.push(pose);
          }
        }
      }
    }
  }
  return out;
}

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(a, rnd) {
  const arr = a.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** 均匀采样：保留首尾并等间隔取点，比随机抽样更能覆盖到「唯一解」的规整形状 */
function evenlySample(arr, n) {
  if (arr.length <= n) return arr;
  const out = [];
  for (let i = 0; i < n; i++) out.push(arr[Math.round((i * (arr.length - 1)) / (n - 1))]);
  return out;
}

/**
 * 穷举贴合法：第一块固定在原点，后续每块枚举所有「顶点粘合 + 45° 旋转 + 不重叠」的位姿。
 * 候选过多时按均匀间隔采样，组合数超上限时截断——目标不是找全部解，而是把
 * 「两块拼正方形」这种唯一又规整的拼法稳稳覆盖到。
 */
function sampleArrangements(ids, { perNode = 400, maxNodes = 12000 } = {}) {
  const first = ids[0];
  const firstPose = { x: 0, y: 0, rot: 0, flip: false };
  let frontier = [
    [{ id: first, pose: firstPose, poly: applyPose(PIECE_POLY[first], firstPose) }],
  ];

  for (let k = 1; k < ids.length; k++) {
    const id = ids[k];
    const next = [];
    for (const node of frontier) {
      const polys = node.map((p) => p.poly);
      let cands = candidates(id, polys).filter((pose) => {
        const poly = applyPose(PIECE_POLY[id], pose);
        if (polys.some((q) => convexOverlap(poly, q))) return false;
        return polys.some((q) => sharedEdgeLength(poly, q) > 0.3);
      });
      cands = evenlySample(cands, perNode);
      for (const c of cands) {
        next.push([...node, { id, pose: c, poly: applyPose(PIECE_POLY[id], c) }]);
        if (next.length >= maxNodes) break;
      }
      if (next.length >= maxNodes) break;
    }
    frontier = next;
    if (!frontier.length) return [];
  }
  return frontier.map((node) => node);
}

function simplifyRing(ring, eps = 1e-4) {
  let pts = ring.slice();
  // 首尾重复
  if (pts.length > 1) {
    const a = pts[0];
    const b = pts[pts.length - 1];
    if (Math.abs(a[0] - b[0]) < eps && Math.abs(a[1] - b[1]) < eps) pts.pop();
  }
  // 相邻重复
  pts = pts.filter((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > eps;
  });
  // 共线中间点
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[(i - 1 + pts.length) % pts.length];
    const b = pts[i];
    const c = pts[(i + 1) % pts.length];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
    if (Math.abs(cross) / len > eps * 100) out.push(b);
  }
  return out.length >= 3 ? out : pts;
}

function unionOutline(polys) {
  let res = null;
  for (const poly of polys) {
    // 量化到 1e-4：两块共边时顶点必须逐位相同，否则布尔运算会当成没接触、并集裂成两块
    const m = [[poly.map(([x, y]) => [round(x, 4), round(y, 4)])]];
    res = res ? pc.union(res, m) : m;
  }
  return res;
}

/** 形状可读性打分：越像小朋友认得出的简单图形越高 */
function score(ring, area) {
  const b = bboxOf([ring]);
  const fill = area / (b.w * b.h);
  const ref = reflexCount(ring);
  const onGrid = ring.every(([x, y]) => Math.abs(x * 2 - Math.round(x * 2)) < 1e-6 && Math.abs(y * 2 - Math.round(y * 2)) < 1e-6);
  const ratio = Math.max(b.w / b.h, b.h / b.w);
  const ratioNice = Math.abs(ratio - Math.round(ratio * 2) / 2) < 0.06 ? 1 : 0;
  return (
    (onGrid ? 0.8 : 0) +
    Math.max(0, 4 - ref) * 1.3 +
    fill * 3.2 +
    ratioNice * 0.8 -
    Math.max(0, ring.length - 5) * 0.4 -
    (ratio > 3 ? 1.5 : 0)
  );
}

function describe(ring, area) {
  const n = ring.length;
  const ref = reflexCount(ring);
  const b = bboxOf([ring]);
  const ratio = b.w / b.h;
  if (n === 3) return '三角形';
  if (n === 4) {
    const fill = area / (b.w * b.h);
    const rect = fill > 0.97; // 轴对齐矩形填充率=1；斜的平行四边形只有 sin(夹角)
    if (rect) return Math.abs(ratio - 1) < 0.06 ? '正方形' : '长方形';
    if (Math.abs(ratio - 1) < 0.06) return '菱形';
    return '斜四边形';
  }
  return ref > 0 ? `${n} 边形·有凹角` : `${n} 边形`;
}

const SUBSETS = [
  ['small-a', 'small-b'],
  ['big-a', 'big-b'],
  ['square', 'small-a', 'small-b'],
  ['med', 'small-a', 'small-b'],
  ['para', 'small-a', 'small-b'],
  ['med', 'square'],
  ['big-a', 'med'],
  ['big-a', 'square'],
];

const result = {};
for (const ids of SUBSETS) {
  const key = ids.join('+');
  const area = ids.reduce((s, id) => s + PIECE_AREA[id], 0);
  const seen = new Set();
  const found = [];

  for (const placed of sampleArrangements(ids)) {
    const pb = bboxOf(placed.map((p) => p.poly));
    if (Math.max(pb.w, pb.h) > 9) continue;
    let outline;
    try {
      outline = unionOutline(placed.map((p) => p.poly));
    } catch {
      continue;
    }
    if (outline.length !== 1 || outline[0].length !== 1) continue;
    const ring = simplifyRing(outline[0][0]);
    if (ring.length < 3 || ring.length > 8) continue;
    // 非相邻重复点 = 自触环，画出来是乱七八糟的折线，直接丢弃
    const dup = ring.some((p, i) =>
      ring.some((q, j) => i !== j && Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6),
    );
    if (dup) continue;
    const a = Math.abs(polyArea(ring));
    if (Math.abs(a - area) > 0.05) continue;

    const sig = ring
      .map(([x, y]) => `${round(x, 1)}:${round(y, 1)}`)
      .sort()
      .join(';');
    if (seen.has(sig)) continue;
    seen.add(sig);

    const box = bboxOf([ring]);
    const normalized = ring.map(([x, y]) => [round(x - box.minX, 2), round(y - box.minY, 2)]);
    // 极简形状才适合 5 岁：凹角 ≤ 1、顶点 ≤ 7
    if (reflexCount(normalized) > 1 || normalized.length > 7) continue;

    found.push({
      score: round(score(normalized, a), 2),
      shape: describe(normalized, a),
      bbox: { w: round(box.w, 2), h: round(box.h, 2) },
      silhouette: normalized,
      solutions: placed.map((p) => ({
        piece: p.id,
        x: round(p.pose.x - box.minX, 3),
        y: round(p.pose.y - box.minY, 3),
        rot: p.pose.rot,
        flip: !!p.pose.flip,
      })),
    });
  }

  found.sort((x, y) => y.score - x.score);
  result[key] = { area, count: found.length, top: found.slice(0, 12) };
}

if (!process.argv.includes('--write')) {
  console.log(JSON.stringify(result, null, 1));
  process.exit(0);
}

/**
 * 入选清单：每个子集按「形状类别」取分最高的一个。
 * 顺序 = 关卡顺序，从「两块拼最规整的图形」开始，逐步加块。
 */
const PICKS = [
  { ids: ['small-a', 'small-b'], shape: '正方形', name: '小方砖', tip: '两块小三角拼成一块方砖' },
  { ids: ['small-a', 'small-b'], shape: '三角形', name: '小帐篷', tip: '两块小三角拼成小帐篷' },
  { ids: ['big-a', 'big-b'], shape: '正方形', name: '大方砖', tip: '两块大三角拼成大方砖' },
  { ids: ['big-a', 'big-b'], shape: '三角形', name: '大山', tip: '两块大三角拼成一座大山' },
  { ids: ['square', 'small-a', 'small-b'], shape: '长方形', name: '长饼干', tip: '正方形夹两块小三角' },
  { ids: ['med', 'small-a', 'small-b'], shape: '三角形', name: '尖帽子', tip: '中三角加两块小三角' },
  { ids: ['med', 'small-a', 'small-b'], shape: '斜四边形', name: '小旗子', tip: '中三角加两块小三角，拼成小旗' },
  { ids: ['para', 'small-a', 'small-b'], shape: '斜四边形', name: '斜滑梯', tip: '平行四边形加两块小三角' },
];

const seenSig = new Set();
const picked = [];
for (const pick of PICKS) {
  const group = result[pick.ids.join('+')];
  if (!group) throw new Error(`没有候选：${pick.ids.join('+')}`);
  const hit = group.top.find((c) => c.shape.startsWith(pick.shape));
  if (!hit) throw new Error(`${pick.ids.join('+')} 里没有 ${pick.shape}`);
  const sig = hit.silhouette
    .map(([x, y]) => `${round(x, 1)}:${round(y, 1)}`)
    .sort()
    .join(';');
  if (seenSig.has(sig)) {
    console.warn(`跳过重复形状：${pick.name}`);
    continue;
  }
  seenSig.add(sig);
  picked.push({ ...pick, ...hit });
}

const kidLevels = picked.map((c, i) => ({
  id: `tangram-kid-${String(i + 1).padStart(2, '0')}`,
  name: c.name,
  difficulty: 0,
  pieces: c.ids,
  silhouette: [c.silhouette],
  solutions: [c.solutions],
  parSteps: c.ids.length + 2,
  parTimeSec: 45 + c.ids.length * 15,
  bbox: c.bbox,
  tip: c.tip,
}));

const target = process.argv[process.argv.indexOf('--write') + 1] ?? 'public/levels/tangram.json';
const { readFileSync, writeFileSync } = await import('node:fs');
const pack = JSON.parse(readFileSync(target, 'utf8'));
// 简单关卡排在最前面：小朋友从第 1 关开始就有得玩
const keep = pack.levels.filter((l) => !l.id.startsWith('tangram-kid-'));
const next = { ...pack, levels: [...kidLevels, ...keep] };
writeFileSync(target, JSON.stringify(next, null, 1), 'utf8');
console.log(`${kidLevels.length} 个小朋友关卡已写入 ${target}（总 ${next.levels.length} 关）`);
for (const l of kidLevels) console.log(`  ${l.id} ${l.name} ${l.pieces.length}块 轮廓${l.silhouette[0].length}点`);
