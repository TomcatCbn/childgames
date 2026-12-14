import type { ReactNode } from 'react';
import { IconButton } from './Button';
import { IconBack } from './icons';

/**
 * 游戏页顶部条：退出按钮 + 标题 + 难度徽标 + 副标题 + 右侧统计。
 * 和 sudoku / tangram 的页头同一套样式，新增的小游戏直接复用，避免各写各的。
 */
export function GameHeader({
  title,
  badge,
  sub,
  onExit,
  right,
}: {
  title: string;
  badge?: string;
  sub?: string;
  onExit: () => void;
  right?: ReactNode;
}) {
  return (
    <header className="flex items-start gap-2">
      <IconButton label="退出本关" onClick={onExit}>
        <IconBack size={18} />
      </IconButton>
      <div className="min-w-0 flex-1 pt-1">
        <div className="flex items-center gap-2">
          <h1 className="truncate text-lg font-semibold leading-tight">{title}</h1>
          {badge ? (
            <span className="shrink-0 rounded-full bg-secondary-soft px-2 py-0.5 text-[11px] font-medium text-secondary">
              {badge}
            </span>
          ) : null}
        </div>
        {sub ? <p className="truncate text-[12px] text-muted-fg">{sub}</p> : null}
      </div>
      {right ? <div className="shrink-0 pt-0.5 text-right">{right}</div> : null}
    </header>
  );
}
