import { forwardRef, useId } from 'react';
import type { LevelDef } from './engine/level';
import type { TangramApi } from './engine/useTangram';
import type { Pose } from '@sdk/geometry2d';
import { pieceById, type PieceId } from './engine/pieces';
import { PieceShape, pointsAttr, withAlpha } from './PieceShape';

/** SVG 里一律用具体颜色 + rgba，不用 var(--color-*) 也不用 fill-opacity：
    部分移动端内核在 SVG 呈现属性里解析 CSS 变量会失败（回退成纯黑），
    而 opacity 类属性会触发合成组，同样可能被整层画黑。 */
const CARD = '#ffffff';
const ACCENT = '#8b5cf6';
const SIL_FILL = 'rgba(71,85,105,0.2)';
const SIL_STROKE = 'rgba(71,85,105,0.5)';
const SIL_EDGE = 'rgba(71,85,105,0.16)';
const GRID_FINE = 'rgba(71,85,105,0.16)';
const GRID_BOLD = 'rgba(71,85,105,0.26)';

function silhouettePath(level: LevelDef): string {
  return level.silhouette
    .map((poly) => `M ${poly.map(([x, y]) => `${x} ${y}`).join(' L ')} Z`)
    .join(' ');
}

export const Board = forwardRef<
  SVGSVGElement,
  {
    level: LevelDef;
    api: TangramApi;
    /** 拖动中那块积木的实时位姿（覆盖它自己的 pose）。拖动不再用浮层，
        直接让画布里的这块积木本体跟手——和平时显示它走同一条渲染路径。 */
    dragPose: { id: PieceId; pose: Pose } | null;
    /** 落位预览位姿；传入即在画布上显示吸附目标轮廓 */
    previewPose: { id: PieceId; pose: Pose } | null;
    onPiecePointerDown: (id: PieceId, pose: Pose, clientX: number, clientY: number) => void;
  }
>(function Board({ level, api, dragPose, previewPose, onPiecePointerDown }, ref) {
  const b = api.bounds;
  const vb = `${b.minX} ${b.minY} ${b.maxX - b.minX} ${b.maxY - b.minY}`;
  const gridId = useId().replace(/:/g, '');

  // 拖动中的块永远排在最后（画在最上层），不会被别的块压住
  const live: { id: PieceId; pose: Pose }[] = api.pieces
    .filter((p) => p.pose && p.id !== dragPose?.id)
    .map((p) => ({ id: p.id, pose: p.pose as Pose }));
  if (dragPose) live.push({ id: dragPose.id, pose: dragPose.pose });

  return (
    <div
      className={`relative h-full w-full rounded-[18px] border-2 border-line bg-card/70 ${
        dragPose ? 'z-30' : ''
      }`}
    >
      <svg
        ref={ref}
        viewBox={vb}
        className="block h-full w-full touch-none select-none"
        /* overflow 可见：从托盘拖出的积木要能跟手滑到画布之外，
           否则一按下就"消失"。SVG 内容本身都在 viewBox 内，不会糊到圆角外面。 */
        style={{ touchAction: 'none', overflow: 'visible' }}
        role="application"
        aria-label="七巧板画布：拖动积木填充灰色剪影，一格为一个面积单位"
      >
        <defs>
          {/* 1 世界单位 = 1 面积单位的方格，作为尺寸参照 */}
          <pattern id={`grid-s-${gridId}`} width="1" height="1" patternUnits="userSpaceOnUse">
            <path d="M 1 0 L 0 0 0 1" fill="none" stroke={GRID_FINE} strokeWidth="0.02" />
          </pattern>
          <pattern id={`grid-l-${gridId}`} width="4" height="4" patternUnits="userSpaceOnUse">
            <rect width="4" height="4" fill={`url(#grid-s-${gridId})`} />
            <path d="M 4 0 L 0 0 0 4" fill="none" stroke={GRID_BOLD} strokeWidth="0.035" />
          </pattern>
        </defs>

        <rect
          x={b.minX}
          y={b.minY}
          width={b.maxX - b.minX}
          height={b.maxY - b.minY}
          fill={`url(#grid-l-${gridId})`}
          pointerEvents="none"
        />

        <path
          d={silhouettePath(level)}
          fill={SIL_FILL}
          stroke={SIL_STROKE}
          strokeWidth={1.5}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />

        {level.silhouette.map((poly, i) => (
          <polygon
            key={i}
            points={pointsAttr(poly)}
            fill="none"
            stroke={SIL_EDGE}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
        ))}

        {/* 落位预览画在积木之下：拖动中的块不透明地跟手，被它盖住的部分本来就重合 */}
        {previewPose && <DropPreview id={previewPose.id} pose={previewPose.pose} />}

        {live.map((p) => (
          <PieceShape
            key={p.id}
            piece={pieceById(p.id)}
            pose={p.pose}
            selected={api.selected === p.id && dragPose?.id !== p.id}
            onPointerDown={(e) => {
              e.stopPropagation();
              onPiecePointerDown(p.id, p.pose, e.clientX, e.clientY);
            }}
          />
        ))}

        {api.selected && dragPose?.id !== api.selected && (
          <SelectedHandle api={api} id={api.selected} />
        )}
      </svg>
    </div>
  );
});

/** 落位预览：只画虚线轮廓（不填充、不半透明），松手前就能看清会落在哪 */
function DropPreview({ id, pose }: { id: PieceId; pose: Pose }) {
  const piece = pieceById(id);
  const pts = piece.poly.map(([x, y]) => {
    const flipX = pose.flip ? -x : x;
    const r = (pose.rot * Math.PI) / 180;
    return [flipX * Math.cos(r) - y * Math.sin(r) + pose.x, flipX * Math.sin(r) + y * Math.cos(r) + pose.y] as const;
  });
  return (
    <g pointerEvents="none">
      <polygon
        points={pts.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ')}
        fill={withAlpha(piece.color, 0.3)}
        stroke={piece.color}
        strokeWidth={2}
        strokeDasharray="6 4"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        className="drop-preview"
      />
      {pts.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r={0.08}
          fill={CARD}
          stroke={piece.color}
          strokeWidth={1.4}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  );
}

function SelectedHandle({ api, id }: { api: TangramApi; id: PieceId }) {
  const piece = pieceById(id);
  const st = api.pieces.find((p) => p.id === id);
  if (!st?.pose) return null;
  const pose = st.pose;
  const r = piece.radius;
  const x = pose.x + r + 0.3;
  const y = pose.y - r - 0.26;

  return (
    <g>
      <line
        x1={pose.x + r * 0.55}
        y1={pose.y - r * 0.55}
        x2={x - 0.12}
        y2={y + 0.12}
        stroke={ACCENT}
        strokeWidth={1}
        strokeDasharray="3 3"
        vectorEffect="non-scaling-stroke"
      />
      {/* 点击热区直接挂在 <g> 上，不再垫一个 fill="transparent" 的圆：
          transparent 在个别内核里解析失败会变成纯黑实心圆。 */}
      <g
        transform={`translate(${x} ${y})`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => api.rotate(id, 45)}
        style={{ cursor: 'pointer' }}
        role="button"
        aria-label="顺时针旋转 45 度"
      >
        <circle r={0.22} fill={CARD} stroke={ACCENT} strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
        <path
          d="M -0.085 -0.02 A 0.085 0.085 0 1 1 -0.035 0.075"
          fill="none"
          stroke={ACCENT}
          strokeWidth={1.4}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </g>
    </g>
  );
}
