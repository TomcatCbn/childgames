import { transformPoint, type Pose, type Vec } from '@sdk/geometry2d';
import type { PieceDef } from './engine/pieces';

export function pointsAttr(poly: Vec[]): string {
  return poly.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(' ');
}

/** #RRGGBB → rgba()。SVG 里一律不用 fill-opacity / opacity 属性：
    部分移动端 WebView 会把「带透明度/合成组的 SVG 元素」整层光栅化成黑块，
    而 rgba 只是一个普通填充色，不触发任何分组或合成。 */
export function withAlpha(hex: string, a: number): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}

export function PieceShape({
  piece,
  pose,
  selected,
  onPointerDown,
}: {
  piece: PieceDef;
  pose: Pose;
  selected?: boolean;
  onPointerDown?: (e: React.PointerEvent) => void;
}) {
  const transform = `translate(${pose.x} ${pose.y}) rotate(${pose.rot}) scale(${pose.flip ? -1 : 1} 1)`;
  return (
    <g
      data-piece={piece.id}
      data-selected={selected ? 'true' : 'false'}
      transform={transform}
      className="board-piece"
      onPointerDown={onPointerDown}
      role={onPointerDown ? 'button' : undefined}
      aria-label={piece.name}
      /* 绝对不能加 tabIndex：可聚焦的 SVG <g> 在**按住拖动**时，
         Chromium / Android WebView 会在元素上画一个巨大的黑色圆盘把它糊住
         （表现就是「一拖就黑圆，啥也看不见」）。键盘操作走 window 上的
         方向键 / Q E F / 1-7，不需要元素级焦点。 */
    >
      {/* 只有「一层填充 + 一圈描边」。不加滤镜、不加组透明度、不叠第二层——
          这些都是移动端把整层画成黑块的经典触发条件。 */}
      <polygon
        points={pointsAttr(piece.poly)}
        fill={piece.color}
        stroke={selected ? '#8b5cf6' : 'rgba(255,255,255,0.72)'}
        strokeWidth={selected ? 0.09 : 0.045}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </g>
  );
}

/** 提示用：显示某块的目标位置虚影 */
export function GhostOutline({ piece, pose }: { piece: PieceDef; pose: Pose }) {
  return (
    <polygon
      points={pointsAttr(piece.poly.map((v) => transformPoint(v, pose)))}
      fill="none"
      stroke="#8b5cf6"
      strokeWidth={1.6}
      strokeDasharray="6 4"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
      pointerEvents="none"
    />
  );
}
