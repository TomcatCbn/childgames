import type { ReactNode } from 'react';

/**
 * 「图形宝宝找家」的图形与颜色。
 *
 * 颜色不是唯一线索：除了红/黄/蓝/绿，每种颜色还带一种纹理（实心 / 斜纹 / 圆点 / 格纹），
 * 红绿色弱或屏幕偏色时也能分得出来。图形本身也各有轮廓，不依赖颜色也能认。
 * 所有颜色写死成具体色值（不引用 CSS 变量）—— 部分内核解析不了 SVG 呈现属性里的 var()。
 */
export type ShapeId = 'circle' | 'square' | 'triangle' | 'star' | 'heart' | 'hex';
export type ColorId = 'red' | 'yellow' | 'blue' | 'green';

export const SHAPE_ORDER: ShapeId[] = ['circle', 'square', 'triangle', 'star', 'heart', 'hex'];
export const COLOR_ORDER: ColorId[] = ['red', 'yellow', 'blue', 'green'];

export const SHAPE_LABEL: Record<ShapeId, string> = {
  circle: '圆形',
  square: '方形',
  triangle: '三角形',
  star: '星星',
  heart: '爱心',
  hex: '六边形',
};

export const COLOR_LABEL: Record<ColorId, string> = {
  red: '红色',
  yellow: '黄色',
  blue: '蓝色',
  green: '绿色',
};

type PatternKind = 'solid' | 'stripes' | 'dots' | 'grid';

export const COLOR_HEX: Record<ColorId, { fill: string; stroke: string; pattern: PatternKind }> = {
  red: { fill: '#ef4444', stroke: '#b91c1c', pattern: 'solid' },
  yellow: { fill: '#fbbf24', stroke: '#b45309', pattern: 'stripes' },
  blue: { fill: '#60a5fa', stroke: '#1d4ed8', pattern: 'dots' },
  green: { fill: '#4ade80', stroke: '#15803d', pattern: 'grid' },
};

const STAR =
  'M50 12 L59.4 38 L86 38.5 L64.6 55 L72 81 L50 65 L28 81 L35.4 55 L14 38.5 L40.6 38 Z';

const SHAPE_NODE: Record<ShapeId, ReactNode> = {
  circle: <circle cx="50" cy="50" r="34" />,
  square: <rect x="20" y="20" width="60" height="60" rx="11" />,
  triangle: <path d="M50 20 L82 76 L18 76 Z" />,
  star: <path d={STAR} />,
  heart: (
    <path d="M50 82 C18 60 13 39 27 28 C38 20 47 25 50 32 C53 25 62 20 73 28 C87 39 82 60 50 82 Z" />
  ),
  hex: <path d="M50 16 L80 33 L80 67 L50 84 L20 67 L20 33 Z" />,
};

const STROKE_W: Record<ShapeId, number> = {
  circle: 8,
  square: 8,
  triangle: 9,
  star: 6,
  heart: 8,
  hex: 8,
};

/** 每局只渲染一次：四种颜色的纹理底纹，图形用 fill="url(#shp-xxx)" 引用 */
export function ShapePatternDefs() {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="shp-yellow" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="18" height="18" fill="#fbbf24" />
          <rect width="7" height="18" fill="#fde68a" />
        </pattern>
        <pattern id="shp-blue" width="16" height="16" patternUnits="userSpaceOnUse">
          <rect width="16" height="16" fill="#60a5fa" />
          <circle cx="4.5" cy="4.5" r="2.6" fill="#bfdbfe" />
          <circle cx="12.5" cy="12.5" r="2.6" fill="#bfdbfe" />
        </pattern>
        <pattern id="shp-green" width="18" height="18" patternUnits="userSpaceOnUse">
          <rect width="18" height="18" fill="#4ade80" />
          <path d="M0 9 H18 M9 0 V18" stroke="#bbf7d0" strokeWidth="3.4" />
        </pattern>
      </defs>
    </svg>
  );
}

/** 100×100 坐标系里的图形本体，可以被 <g transform> 缩放复用（大厅缩略图要用） */
export function ShapeArt({
  shape,
  color,
  plain,
}: {
  shape: ShapeId;
  color?: ColorId;
  /** 缩略图/图标里不引用图案，直接纯色填充 */
  plain?: boolean;
}) {
  const def = color ? COLOR_HEX[color] : null;
  const fill = !def
    ? '#ddd6fe'
    : def.pattern === 'solid' || plain
      ? def.fill
      : `url(#shp-${color})`;
  const stroke = def ? def.stroke : '#8b5cf6';
  return (
    <g
      fill={fill}
      stroke={stroke}
      strokeWidth={STROKE_W[shape]}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {SHAPE_NODE[shape]}
    </g>
  );
}

export function ShapeAsset({
  shape,
  color,
  plain,
  className,
}: {
  shape: ShapeId;
  color?: ColorId;
  plain?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      aria-hidden="true"
      focusable="false"
      overflow="visible"
    >
      <ShapeArt shape={shape} color={color} plain={plain} />
    </svg>
  );
}

export function colorName(c: ColorId): string {
  return COLOR_LABEL[c];
}
