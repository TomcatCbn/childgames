import type { CSSProperties, ReactNode } from 'react';

/**
 * 四宫格数独用到的图形。
 *
 * 只用纯色填充 + 同色描边（圆角靠 strokeLinejoin=round 做）：
 * 上一版七巧板踩过坑 —— SVG 上的 filter / drop-shadow 会让部分移动端 WebView
 * 把整层光栅化成黑色块。这里一律不用滤镜、不用遮罩渐变。
 */
export type SymbolId = 'circle' | 'tri' | 'star' | 'heart' | 'square' | 'hex';

interface ShapeDef {
  color: string;
  label: string;
  /** 同色描边宽度，用来给尖角倒圆，越大越圆润 */
  sw: number;
  node: ReactNode;
}

const STAR =
  'M50 12 L59.4 38 L86 38.5 L64.6 55 L72 81 L50 65 L28 81 L35.4 55 L14 38.5 L40.6 38 Z';

const SHAPES: Record<SymbolId, ShapeDef> = {
  circle: {
    color: '#ec4899',
    label: '圆形',
    sw: 0,
    node: <circle cx="50" cy="50" r="36" />,
  },
  tri: {
    color: '#8b5cf6',
    label: '三角',
    sw: 10,
    node: <path d="M50 20 L82 76 L18 76 Z" />,
  },
  star: {
    color: '#f59e0b',
    label: '星星',
    sw: 7,
    node: <path d={STAR} />,
  },
  heart: {
    color: '#14b8a6',
    label: '爱心',
    sw: 9,
    node: (
      <path d="M50 82 C18 60 13 39 27 28 C38 20 47 25 50 32 C53 25 62 20 73 28 C87 39 82 60 50 82 Z" />
    ),
  },
  square: {
    color: '#3b82f6',
    label: '方块',
    sw: 7,
    node: <rect x="20" y="20" width="60" height="60" rx="11" />,
  },
  hex: {
    color: '#22c55e',
    label: '六边形',
    sw: 9,
    node: <path d="M50 16 L80 33 L80 67 L50 84 L20 67 L20 33 Z" />,
  },
};

/** 每关只用到 4 个图形，四套配色轮着来，关卡看起来不重复 */
export const PALETTES: Record<string, SymbolId[]> = {
  p0: ['circle', 'tri', 'star', 'heart'],
  p1: ['square', 'star', 'hex', 'heart'],
  p2: ['tri', 'circle', 'square', 'hex'],
  p3: ['star', 'heart', 'circle', 'square'],
};

export function paletteOf(name: string | undefined): SymbolId[] {
  return PALETTES[name ?? 'p0'] ?? PALETTES.p0;
}

export function symbolLabel(id: SymbolId): string {
  return SHAPES[id].label;
}

export function shapeColor(id: SymbolId): string {
  return SHAPES[id].color;
}

/** 100×100 坐标系里的图形本体，可被 <g transform> 缩放复用（大厅缩略图要用） */
export function ShapeArt({ id }: { id: SymbolId }) {
  const def = SHAPES[id];
  return (
    <g fill={def.color} stroke={def.color} strokeWidth={def.sw} strokeLinejoin="round" strokeLinecap="round">
      {def.node}
    </g>
  );
}

export function Shape({
  id,
  className,
  style,
}: {
  id: SymbolId;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden="true" focusable="false">
      <ShapeArt id={id} />
    </svg>
  );
}
