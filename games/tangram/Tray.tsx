import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { pieceById, type PieceDef, type PieceId } from './engine/pieces';
import { pointsAttr } from './PieceShape';
import type { TangramApi } from './engine/useTangram';

/**
 * 积木盘 = 一个大方格子，七块七巧板随机散在里面。
 * 不使用缩略图坐标系：每块都用真实的局部几何（质心归零的原始顶点），
 * 只做「平移 + 45° 倍数旋转」，因此形状与各块之间的尺寸比例和画布完全一致。
 *
 * 尺寸策略：优先 1:1（1 世界单位 = 画布上 1 世界单位的像素），
 * 只有托盘面积不足以散开七块时才整体等比缩小，绝不单独缩放某一块。
 */
interface ScatterPose {
  id: PieceId;
  x: number;
  y: number;
  rot: number;
}

/** 托盘内至少留出的世界面积（单位²）：七块合计 16，留 8 倍左右的空隙才散得开 */
const MIN_AREA = 124;
/** 块与块之间的最小间隙（世界单位），依次放宽直到放得下 */
const GAPS = [0.5, 0.38, 0.26, 0.16, 0.08, 0.02];
const ATTEMPTS = 600;

/** 确定性随机：同一 seed 下布局稳定，窗口尺寸变化不会让积木乱跳 */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 随机散放：按外接圆半径从大到小依次落位，圆心距 ≥ 两半径之和 + 间隙，
 * 因此任意旋转下都不会压到彼此，也不会越出托盘边界。
 */
function scatterLayout(w: number, h: number, seed: number, ids: PieceId[]): ScatterPose[] {
  const rnd = mulberry32(seed);
  const order = ids.map((id) => pieceById(id)).sort((a, b) => b.radius - a.radius);

  for (const gap of GAPS) {
    const spots: { x: number; y: number; r: number }[] = [];
    let ok = true;
    for (const piece of order) {
      const r = piece.radius;
      const m = r + 0.1;
      const spanX = w - 2 * m;
      const spanY = h - 2 * m;
      if (spanX <= 0 || spanY <= 0) {
        ok = false;
        break;
      }
      let spot: { x: number; y: number } | null = null;
      for (let i = 0; i < ATTEMPTS; i++) {
        const x = m + rnd() * spanX;
        const y = m + rnd() * spanY;
        if (spots.every((s) => Math.hypot(s.x - x, s.y - y) >= s.r + r + gap)) {
          spot = { x, y };
          break;
        }
      }
      if (!spot) {
        ok = false;
        break;
      }
      spots.push({ ...spot, r });
    }
    if (ok) {
      return order.map((piece, i) => ({
        id: piece.id,
        x: spots[i].x,
        y: spots[i].y,
        rot: Math.floor(rnd() * 8) * 45,
      }));
    }
  }

  // 兜底（托盘被压到极小）：按等分网格摆，保证七块都可见可选
  const cols = Math.max(1, Math.ceil(Math.sqrt(order.length * (w / Math.max(h, 0.001)))));
  const rows = Math.ceil(order.length / cols);
  return order.map((piece, i) => ({
    id: piece.id,
    x: ((i % cols) + 0.5) * (w / cols),
    y: (Math.floor(i / cols) + 0.5) * (h / rows),
    rot: 0,
  }));
}

function areaUnits(piece: PieceDef): number {
  return Math.round(piece.area);
}

/**
 * 块很少时（小朋友关卡只发 2–3 块）纯随机撒点容易全挤在角落、中间一大片空。
 * 改成沿长边等分，每块在自己那一段里居中 + 小幅抖动，分散得更均匀也更好拖。
 */
function spreadEven(w: number, h: number, ids: PieceId[], seed: number): ScatterPose[] {
  const rnd = mulberry32(seed);
  const n = ids.length;
  const alongX = w >= h;
  const len = alongX ? w : h;
  const cross = alongX ? h : w;
  const seg = len / n;

  let jitter = 0.22;
  for (let attempt = 0; attempt < 4; attempt++) {
    const out = ids.map((id, i) => {
      const r = pieceById(id).radius + 0.1;
      const clamp = (v: number, max: number) => Math.min(Math.max(v, r), Math.max(r, max - r));
      const main = clamp((i + 0.5) * seg + (rnd() - 0.5) * seg * jitter, len);
      const side = clamp(cross / 2 + (rnd() - 0.5) * Math.max(0, cross - 2 * r) * 0.6, cross);
      return {
        id,
        x: alongX ? main : side,
        y: alongX ? side : main,
        rot: Math.floor(rnd() * 8) * 45,
      };
    });
    const clean = out.every((a, i) =>
      out.every((b, j) => {
        if (i === j) return true;
        const ra = pieceById(a.id).radius;
        const rb = pieceById(b.id).radius;
        return Math.hypot(a.x - b.x, a.y - b.y) >= ra + rb + 0.02;
      }),
    );
    if (clean) return out;
    jitter *= 0.4;
  }
  // 极窄托盘下退化为等分直线，保证不重叠
  return ids.map((id, i) => ({
    id,
    x: alongX ? (i + 0.5) * seg : w / 2,
    y: alongX ? h / 2 : (i + 0.5) * seg,
    rot: 0,
  }));
}

export function Tray({
  api,
  getUnitPx,
  draggingId,
  onDragStart,
}: {
  api: TangramApi;
  /** 画布上 1 世界单位 = 多少屏幕像素，用于让托盘里的块保持原尺寸 */
  getUnitPx: () => number;
  /** 正在被拖出的块：它在画布上跟手，托盘里就不该再画一份 */
  draggingId: string | null;
  onDragStart: (id: string, clientX: number, clientY: number, rot: number) => void;
}) {
  const pieceIds = api.pieceIds;
  const placedCount = api.pieces.filter((p) => p.pose).length;
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const seedRef = useRef(Math.floor(Math.random() * 1e9));
  const uid = useId().replace(/:/g, '');
  const gridId = `tray-grid-${uid}`;
  const grid4Id = `tray-grid4-${uid}`;

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setBox((prev) =>
        prev.w === Math.round(r.width) && prev.h === Math.round(r.height)
          ? prev
          : { w: Math.round(r.width), h: Math.round(r.height) },
      );
    };
    measure();
    // 首帧布局可能还没稳定（flex 高度依赖兄弟节点），下一帧再量一次
    const raf = requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  /** 每世界单位像素：先按画布原尺寸取，托盘太小时整体等比缩小 */
  const ppu = useMemo(() => {
    const base = Math.min(Math.max(getUnitPx() || 40, 16), 90);
    if (box.w < 24 || box.h < 24) return base;
    const fit = Math.sqrt((box.w * box.h) / MIN_AREA);
    return Math.min(base, fit);
  }, [box.w, box.h, getUnitPx]);

  const worldW = box.w > 0 ? box.w / ppu : 0;
  const worldH = box.h > 0 ? box.h / ppu : 0;

  const layout = useMemo<ScatterPose[]>(() => {
    if (worldW < 1 || worldH < 1) return [];
    // 2–3 块用等分分散，更多块才用随机撒点（随机在少量块时容易全挤到角落）
    return pieceIds.length <= 3
      ? spreadEven(worldW, worldH, pieceIds, seedRef.current)
      : scatterLayout(worldW, worldH, seedRef.current, pieceIds);
  }, [worldW, worldH, pieceIds]);

  return (
    <div className="clay flex h-full min-h-0 flex-col p-3">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-fg">积木盘 · 散放</span>
        <span className="text-xs text-muted-fg num">
          {placedCount}/{pieceIds.length} 已放置
        </span>
      </div>
      <p className="mb-2 text-[10px] leading-tight text-muted-fg/80">
        原尺寸原形状随机散放 · 拖入画布或点一下放入
      </p>

      <div ref={boxRef} className="relative min-h-0 flex-1">
        <div className="absolute inset-0 overflow-hidden rounded-[14px] border-2 border-line bg-muted">
          {layout.length > 0 && (
            <svg
              viewBox={`0 0 ${worldW} ${worldH}`}
              width="100%"
              height="100%"
              preserveAspectRatio="xMidYMid meet"
              className="block h-full w-full touch-none select-none"
              role="group"
              aria-label="散放的七巧板，点击或拖动积木放入画布"
            >
              {/* 大格子：每 1 世界单位一条淡线，4 单位加粗，与画布同一套尺寸语言 */}
              <defs>
                <pattern id={gridId} width="1" height="1" patternUnits="userSpaceOnUse">
                  <path d="M 0.5 0 V 1 M 0 0.5 H 1" fill="none" stroke="rgba(71,85,105,0.2)" strokeWidth="0.012" />
                </pattern>
                <pattern id={grid4Id} width="4" height="4" patternUnits="userSpaceOnUse">
                  <rect width="4" height="4" fill={`url(#${gridId})`} />
                  <path d="M 0 0 H 4 M 0 0 V 4" fill="none" stroke="rgba(71,85,105,0.3)" strokeWidth="0.024" />
                </pattern>
              </defs>
              <rect x="0" y="0" width={worldW} height={worldH} fill={`url(#${grid4Id})`} pointerEvents="none" />

              {layout.map(({ id, x, y, rot }) => {
                const piece = pieceById(id);
                const placed = Boolean(api.pieces.find((p) => p.id === id)?.pose);
                // 已经被放到画布上的块（以及正被拖出的块）不再占托盘位置：
                // 小朋友一眼就能看出「还剩哪几块」，也不会误点已放置的块。
                if (placed || id === draggingId) return null;
                const selected = api.selected === id;
                const units = areaUnits(piece);
                return (
                  <g
                    key={id}
                    data-thumb={id}
                    transform={`translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${rot})`}
                    role="button"
                    /* 同样不能给 tabIndex：可聚焦的 SVG <g> 按住拖动时会被
                       Chromium 画上巨大的黑色圆盘。键盘放块见 TangramGame 的 1-7。 */
                    aria-label={`${piece.name}（面积 ${units} 格，拖入或点击放入画布）`}
                    className="cursor-grab active:cursor-grabbing"
                    style={{ color: piece.color }}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onDragStart(id, e.clientX, e.clientY, rot);
                    }}
                    onClick={(e) => {
                      // 程序化/辅助技术 click（detail===0）走这里；真实指针由 pointerdown/up 处理
                      if (e.detail !== 0) return;
                      api.takeOut(id);
                    }}
                  >
                    <polygon
                      points={pointsAttr(piece.poly)}
                      fill={piece.color}
                      stroke="rgba(255,255,255,0.92)"
                      strokeWidth={0.035}
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                    {selected && (
                      <polygon
                        points={pointsAttr(piece.poly)}
                        fill="none"
                        stroke="#8b5cf6"
                        strokeWidth={0.06}
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      </div>

      {/* 图例：色块 + 面积份数，键盘/读屏也可辨认 */}
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {pieceIds.map((id) => pieceById(id)).map((piece) => {
          const units = areaUnits(piece);
          return (
            <div key={piece.id} className="flex items-center gap-1" aria-hidden="true">
              <span
                className="inline-block h-2.5 w-2.5 shrink-0 rounded-[3px]"
                style={{ backgroundColor: piece.color }}
              />
              <span className="truncate text-[10px] text-muted-fg num">{units}格</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
