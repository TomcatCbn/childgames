import type { ReactNode } from 'react';
import { Button } from './Button';
import { StarRating } from './StarRating';
import { IconBack, IconPlay, IconRefresh } from './icons';

/**
 * 通关结算面板。两个游戏共用，文案由调用方给。
 * 位置固定在游戏容器的绝对层里，游戏自己的容器要是 relative。
 */
export function WinOverlay({
  stars,
  title,
  stats,
  hasNext,
  nextLabel = '下一关',
  exitLabel = '关卡列表',
  replayLabel = '再玩一次',
  onNext,
  onReplay,
  onExit,
}: {
  stars: number;
  title: string;
  stats?: ReactNode;
  hasNext: boolean;
  nextLabel?: string;
  exitLabel?: string;
  replayLabel?: string;
  onNext: () => void;
  onReplay: () => void;
  onExit: () => void;
}) {
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-black/35 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="win-title"
    >
      <div className="clay pop-in w-full max-w-sm p-6 text-center">
        <div className="mb-1 flex justify-center">
          <StarRating stars={stars} size={40} animate />
        </div>
        <h2 id="win-title" className="mt-2 text-2xl font-semibold">
          {title}
        </h2>
        {stats ? <p className="mt-1 text-sm text-muted-fg">{stats}</p> : null}

        <div className="mt-6 flex flex-col gap-2">
          {hasNext ? (
            <Button size="lg" full onClick={onNext} icon={<IconPlay size={20} />}>
              {nextLabel}
            </Button>
          ) : (
            <Button size="lg" full onClick={onExit} icon={<IconBack size={20} />}>
              返回{exitLabel}
            </Button>
          )}
          <div className="flex gap-2">
            <Button variant="soft" full onClick={onReplay} icon={<IconRefresh size={18} />}>
              {replayLabel}
            </Button>
            <Button variant="ghost" full onClick={onExit}>
              {exitLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
