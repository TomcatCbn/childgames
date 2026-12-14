import { IconStar } from './icons';

export function StarRating({
  stars,
  total = 3,
  size = 20,
  animate = false,
}: {
  stars: number;
  total?: number;
  size?: number;
  animate?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-0.5" role="img" aria-label={`${stars} / ${total} 星`}>
      {Array.from({ length: total }).map((_, i) => {
        const on = i < stars;
        return (
          <span
            key={i}
            className={on && animate ? 'pop-in' : undefined}
            style={{
              color: on ? 'var(--color-accent)' : 'var(--color-line)',
              animationDelay: animate ? `${i * 90}ms` : undefined,
            }}
          >
            <IconStar size={size} style={on ? { fill: 'var(--color-accent)' } : undefined} />
          </span>
        );
      })}
    </span>
  );
}
