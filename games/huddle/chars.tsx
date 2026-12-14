import type { ReactNode } from 'react';
import type { HugColor, HugShape } from './content';

/** 有表情的图形宝宝：圆润的色块 + 圆点眼睛 + 弧形嘴巴，颜色写死具体色值 */
interface CharDef {
  node: ReactNode;
  eyeY: number;
  gap: number;
}

const STAR =
  'M50 12 L59.4 38 L86 38.5 L64.6 55 L72 81 L50 65 L28 81 L35.4 55 L14 38.5 L40.6 38 Z';

const CHAR_DEF: Record<HugShape, CharDef> = {
  circle: { node: <circle cx="50" cy="50" r="38" />, eyeY: 44, gap: 10 },
  square: { node: <rect x="15" y="15" width="70" height="70" rx="16" />, eyeY: 44, gap: 10 },
  triangle: { node: <path d="M50 12 L87 82 L13 82 Z" />, eyeY: 60, gap: 9 },
  star: { node: <path d={STAR} />, eyeY: 48, gap: 8 },
  heart: {
    node: (
      <path d="M50 86 C16 62 10 40 25 28 C37 19 47 24 50 32 C53 24 63 19 75 28 C90 40 84 62 50 86 Z" />
    ),
    eyeY: 46,
    gap: 10,
  },
  hex: { node: <path d="M50 12 L83 31 L83 69 L50 88 L17 69 L17 31 Z" />, eyeY: 48, gap: 10 },
};

/** 100×100 坐标系里的宝宝本体（无背景），可放进 <g transform> 复用（大厅缩略图） */
export function ShapeCharArt({ shape, color }: { shape: HugShape; color: HugColor }) {
  const def = CHAR_DEF[shape];
  const s = Math.max(6, def.gap - 1);
  return (
    <>
      <g fill={color.fill} stroke={color.stroke} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
        {def.node}
      </g>
      <circle cx={50 - def.gap} cy={def.eyeY} r="4.2" fill="#0f172a" />
      <circle cx={50 + def.gap} cy={def.eyeY} r="4.2" fill="#0f172a" />
      <path
        d={`M${50 - s} ${def.eyeY + 9} Q50 ${def.eyeY + 15} ${50 + s} ${def.eyeY + 9}`}
        fill="none"
        stroke="#0f172a"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
    </>
  );
}

export function ShapeChar({
  shape,
  color,
  className,
}: {
  shape: HugShape;
  color: HugColor;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      <ShapeCharArt shape={shape} color={color} />
    </svg>
  );
}
