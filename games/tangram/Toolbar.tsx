import { Button, IconButton } from '@ui/Button';
import { formatTime } from '@ui/format';
import { IconBulb, IconRedo, IconRefresh, IconUndo } from '@ui/icons';
import type { TangramApi } from './engine/useTangram';

export function Toolbar({ api, onReset }: { api: TangramApi; onReset: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="clay-sm flex items-center gap-1 p-1">
        <IconButton label="撤销" onClick={api.undo} disabled={!api.canUndo}>
          <IconUndo size={18} />
        </IconButton>
        <IconButton label="重做" onClick={api.redo} disabled={!api.canRedo}>
          <IconRedo size={18} />
        </IconButton>
      </div>
      <Button variant="soft" size="sm" onClick={api.hint} icon={<IconBulb size={18} />}>
        提示
      </Button>
      <Button variant="ghost" size="sm" onClick={onReset} icon={<IconRefresh size={18} />}>
        重来
      </Button>
      <div className="ml-auto flex items-center gap-3 text-sm text-muted-fg">
        <span className="num">{formatTime(api.seconds)}</span>
        <span className="num">{api.steps} 步</span>
        {api.hints > 0 && <span className="num">提示 {api.hints}</span>}
      </div>
    </div>
  );
}

export { formatTime };
