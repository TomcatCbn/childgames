import { WinOverlay } from '@ui/WinOverlay';
import { formatTime } from '@ui/format';

/** 七巧板的结算面板：文案在这里，骨架用公共组件 */
export function ResultOverlay({
  stars,
  seconds,
  steps,
  hints,
  hasNext,
  onNext,
  onReplay,
  onExit,
}: {
  stars: number;
  seconds: number;
  steps: number;
  hints: number;
  hasNext: boolean;
  onNext: () => void;
  onReplay: () => void;
  onExit: () => void;
}) {
  return (
    <WinOverlay
      stars={stars}
      title="拼好了"
      stats={
        <>
          用时 <span className="num font-medium text-fg">{formatTime(seconds)}</span> · 步数{' '}
          <span className="num font-medium text-fg">{steps}</span>
          {hints > 0 && <> · 提示 {hints} 次</>}
        </>
      }
      hasNext={hasNext}
      onNext={onNext}
      onReplay={onReplay}
      onExit={onExit}
    />
  );
}
