import type { EmotionId } from './content';

/**
 * 四张手写 SVG 心情脸：开心 / 难过 / 生气 / 害怕。
 * 只用圆、弧线、直线画出来，颜色写死具体色值；不依赖 emoji 字体差异，屏幕上更好认。
 */

const FACE: Record<EmotionId, { bg: string; stroke: string; ink: string }> = {
  happy: { bg: '#fde68a', stroke: '#f59e0b', ink: '#78350f' },
  sad: { bg: '#bfdbfe', stroke: '#3b82f6', ink: '#1e3a8a' },
  angry: { bg: '#fecaca', stroke: '#ef4444', ink: '#7f1d1d' },
  scared: { bg: '#ddd6fe', stroke: '#7c3aed', ink: '#4c1d95' },
};

export function EmotionFace({ id, className }: { id: EmotionId; className?: string }) {
  const c = FACE[id];
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      <circle cx="50" cy="50" r="42" fill={c.bg} stroke={c.stroke} strokeWidth="5" />

      {id === 'happy' ? (
        <>
          <circle cx="22" cy="60" r="6" fill="#fb7185" opacity="0.45" />
          <circle cx="78" cy="60" r="6" fill="#fb7185" opacity="0.45" />
          <path
            d="M27 44 Q35 34 43 44"
            fill="none"
            stroke={c.ink}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M57 44 Q65 34 73 44"
            fill="none"
            stroke={c.ink}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M32 59 Q50 80 68 59"
            fill="none"
            stroke={c.ink}
            strokeWidth="5"
            strokeLinecap="round"
          />
        </>
      ) : null}

      {id === 'sad' ? (
        <>
          <path d="M24 36 L40 31" stroke={c.ink} strokeWidth="4" strokeLinecap="round" />
          <path d="M76 36 L60 31" stroke={c.ink} strokeWidth="4" strokeLinecap="round" />
          <circle cx="35" cy="45" r="4.5" fill={c.ink} />
          <circle cx="65" cy="45" r="4.5" fill={c.ink} />
          <path d="M35 54 Q31 63 35 67 Q39 63 35 54 Z" fill="#60a5fa" stroke="#2563eb" strokeWidth="1.5" />
          <path
            d="M34 72 Q50 60 66 72"
            fill="none"
            stroke={c.ink}
            strokeWidth="5"
            strokeLinecap="round"
          />
        </>
      ) : null}

      {id === 'angry' ? (
        <>
          <path d="M24 34 L42 42" stroke={c.ink} strokeWidth="5.5" strokeLinecap="round" />
          <path d="M76 34 L58 42" stroke={c.ink} strokeWidth="5.5" strokeLinecap="round" />
          <circle cx="35" cy="49" r="4.5" fill={c.ink} />
          <circle cx="65" cy="49" r="4.5" fill={c.ink} />
          <path
            d="M33 74 Q50 62 67 74"
            fill="none"
            stroke={c.ink}
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path d="M22 26 Q28 21 34 24" fill="none" stroke={c.ink} strokeWidth="3" strokeLinecap="round" opacity="0.5" />
          <path d="M78 26 Q72 21 66 24" fill="none" stroke={c.ink} strokeWidth="3" strokeLinecap="round" opacity="0.5" />
        </>
      ) : null}

      {id === 'scared' ? (
        <>
          <path d="M25 30 Q35 25 45 30" fill="none" stroke={c.ink} strokeWidth="4" strokeLinecap="round" />
          <path d="M55 30 Q65 25 75 30" fill="none" stroke={c.ink} strokeWidth="4" strokeLinecap="round" />
          <circle cx="35" cy="45" r="9" fill="#ffffff" stroke={c.ink} strokeWidth="3" />
          <circle cx="65" cy="45" r="9" fill="#ffffff" stroke={c.ink} strokeWidth="3" />
          <circle cx="37" cy="47" r="4" fill={c.ink} />
          <circle cx="63" cy="47" r="4" fill={c.ink} />
          <ellipse cx="50" cy="70" rx="10" ry="12" fill={c.ink} />
        </>
      ) : null}
    </svg>
  );
}
