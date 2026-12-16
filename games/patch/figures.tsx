import { TONE, type BrickCell, type FigureSpec } from './content';

/**
 * 「补缺小工匠」的手写 SVG：
 * - SymFigure：对称图形（蝴蝶 / 房子 / 小树 / 小花），用 viewBox 裁成左半、右半或整个；
 *   左半边和右半边拼在一起就是完整图案；
 * - BrickTile：一块砖（颜色 + 花纹）。
 *
 * 颜色全部写死具体色值；不使用 filter；不给 SVG 加 tabindex。
 */

const SPOTS: [number, number][] = [
  [27, 37],
  [35, 47],
  [21, 47],
];

const FRUITS: [number, number][] = [
  [36, 31],
  [30, 47],
  [39, 55],
];

const WINDOWS: [number, number][] = [
  [20, 57],
  [35, 57],
];

function HalfArt({ spec }: { spec: FigureSpec }) {
  const main = TONE[spec.color];
  const acc = TONE[spec.accent];

  if (spec.kind === 'butterfly') {
    return (
      <>
        <ellipse cx="30" cy="40" rx="20" ry="17" fill={main.fill} stroke={main.stroke} strokeWidth="3" />
        <ellipse cx="34" cy="64" rx="14" ry="13" fill={main.fill} stroke={main.stroke} strokeWidth="3" />
        {SPOTS.slice(0, spec.spots).map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="4" fill={acc.fill} stroke={acc.stroke} strokeWidth="1.5" />
        ))}
        <path d="M50 31 C46 21 40 15 34 13" fill="none" stroke="#7c3aed" strokeWidth="3" strokeLinecap="round" />
        <circle cx="34" cy="13" r="3" fill="#7c3aed" />
      </>
    );
  }

  if (spec.kind === 'house') {
    return (
      <>
        <rect x="14" y="48" width="36" height="38" rx="4" fill={main.fill} stroke={main.stroke} strokeWidth="3" />
        <polygon
          points="50,14 8,48 50,48"
          fill={acc.fill}
          stroke={acc.stroke}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {WINDOWS.slice(0, spec.spots).map(([x, y], i) => (
          <rect
            key={i}
            x={x}
            y={y}
            width="12"
            height="13"
            rx="2.5"
            fill="#fef9c3"
            stroke="#b45309"
            strokeWidth="1.8"
          />
        ))}
      </>
    );
  }

  if (spec.kind === 'tree') {
    return (
      <>
        <polygon
          points="50,12 28,42 50,42"
          fill={main.fill}
          stroke={main.stroke}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <polygon
          points="50,34 20,66 50,66"
          fill={main.fill}
          stroke={main.stroke}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {FRUITS.slice(0, spec.spots).map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="4.2" fill={acc.fill} stroke={acc.stroke} strokeWidth="1.5" />
        ))}
      </>
    );
  }

  // flower：左半边两片花瓣（镜像后共四片）
  return (
    <>
      <ellipse
        cx="31"
        cy="33"
        rx="14"
        ry="17"
        transform="rotate(-22 31 33)"
        fill={main.fill}
        stroke={main.stroke}
        strokeWidth="3"
      />
      <ellipse
        cx="31"
        cy="67"
        rx="14"
        ry="17"
        transform="rotate(22 31 67)"
        fill={main.fill}
        stroke={main.stroke}
        strokeWidth="3"
      />
    </>
  );
}

export function SymFigure({
  spec,
  half = 'full',
  className,
}: {
  spec: FigureSpec;
  half?: 'full' | 'left' | 'right';
  className?: string;
}) {
  const viewBox = half === 'full' ? '0 0 100 100' : half === 'left' ? '0 0 50 100' : '50 0 50 100';
  return (
    <svg viewBox={viewBox} className={className} aria-hidden="true" focusable="false">
      {spec.kind === 'tree' ? <rect x="44" y="66" width="12" height="20" rx="3" fill="#92400e" /> : null}
      <HalfArt spec={spec} />
      <g transform="translate(100 0) scale(-1 1)">
        <HalfArt spec={spec} />
      </g>
      {spec.kind === 'butterfly' ? (
        <>
          <ellipse cx="50" cy="51" rx="6" ry="24" fill="#7c3aed" />
          <circle cx="47.5" cy="38" r="1.6" fill="#ffffff" />
          <circle cx="52.5" cy="38" r="1.6" fill="#ffffff" />
        </>
      ) : null}
      {spec.kind === 'house' ? (
        <>
          <rect x="42" y="63" width="16" height="23" rx="3" fill="#b45309" />
          <circle cx="54" cy="75" r="1.8" fill="#fde68a" />
        </>
      ) : null}
      {spec.kind === 'flower' ? (
        <>
          <circle
            cx="50"
            cy="50"
            r="12"
            fill={TONE[spec.accent].fill}
            stroke={TONE[spec.accent].stroke}
            strokeWidth="3"
          />
          <circle cx="46" cy="46" r="2.4" fill="#ffffff" opacity="0.55" />
        </>
      ) : null}
    </svg>
  );
}

export function BrickTile({ cell, className }: { cell: BrickCell; className?: string }) {
  const t = TONE[cell.color];
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      <rect x="6" y="10" width="88" height="80" rx="14" fill={t.fill} stroke={t.stroke} strokeWidth="6" />
      {cell.motif === 'dots' ? (
        <g fill="#ffffff" opacity="0.78">
          <circle cx="30" cy="34" r="6" />
          <circle cx="70" cy="34" r="6" />
          <circle cx="30" cy="66" r="6" />
          <circle cx="70" cy="66" r="6" />
        </g>
      ) : null}
      {cell.motif === 'stripes' ? (
        <g stroke="#ffffff" strokeWidth="8" opacity="0.72" strokeLinecap="round">
          <path d="M22 70 L50 30" />
          <path d="M50 74 L78 34" />
        </g>
      ) : null}
    </svg>
  );
}
