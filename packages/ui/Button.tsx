import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'accent' | 'soft' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-primary text-primary-ink border-white/25',
  secondary: 'bg-secondary text-white border-white/25',
  accent: 'bg-accent text-accent-ink border-white/35',
  soft: 'bg-primary-soft text-primary border-primary/15',
  ghost: 'bg-transparent text-fg border-transparent shadow-none',
  danger: 'bg-danger text-white border-white/20',
};

const SIZES: Record<Size, string> = {
  sm: 'h-9 px-3.5 text-sm gap-1.5 rounded-[12px]',
  md: 'h-11 px-5 text-[15px] gap-2 rounded-[14px]',
  lg: 'h-14 px-7 text-lg gap-2.5 rounded-[18px]',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  full?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  full,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      className={[
        'inline-flex items-center justify-center font-medium border-2 pressable select-none',
        'disabled:opacity-45 disabled:cursor-not-allowed disabled:pressable',
        VARIANTS[variant],
        SIZES[size],
        full ? 'w-full' : '',
        className,
      ].join(' ')}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  tone?: 'neutral' | 'primary' | 'danger';
}

export function IconButton({ label, active, tone = 'neutral', className = '', children, ...rest }: IconButtonProps) {
  const tones = {
    neutral: 'bg-card text-fg border-line',
    primary: 'bg-primary-soft text-primary border-primary/20',
    danger: 'bg-danger/10 text-danger border-danger/20',
  };
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={[
        'inline-flex items-center justify-center rounded-[14px] border-2 pressable',
        'h-11 min-w-11 px-3 gap-1.5 text-sm font-medium',
        active ? 'bg-primary-soft text-primary border-primary/25' : tones[tone],
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Chip({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'primary' | 'accent' }) {
  const tones = {
    muted: 'bg-muted text-muted-fg',
    primary: 'bg-primary-soft text-primary',
    accent: 'bg-accent/15 text-accent-ink',
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}
