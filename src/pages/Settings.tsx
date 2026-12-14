import { useEffect, useState } from 'react';
import { navigate } from '../router';
import { useArcade } from '@platform/store';
import { Button } from '@ui/Button';
import { IconBack, IconCheck, IconMute, IconSound } from '@ui/icons';

function Toggle({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {hint && <div className="text-xs text-muted-fg">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label={label}
        onClick={() => onChange(!value)}
        className={[
          'relative h-8 w-14 shrink-0 rounded-full border-2 transition-colors',
          value ? 'border-primary bg-primary' : 'border-line bg-muted',
        ].join(' ')}
      >
        <span
          className="absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white shadow transition-all"
          style={{ left: value ? '28px' : '2px' }}
        >
          {value ? <IconCheck size={13} style={{ color: 'var(--color-primary)' }} /> : null}
        </span>
      </button>
    </div>
  );
}

export function Settings() {
  const settings = useArcade((s) => s.settings);
  const setSettings = useArcade((s) => s.setSettings);
  const nickname = useArcade((s) => s.nickname);
  const setNickname = useArcade((s) => s.setNickname);
  const resetProgress = useArcade((s) => s.resetProgress);
  const [confirmReset, setConfirmReset] = useState(false);
  const [server, setServer] = useState<'checking' | 'ok' | 'offline'>('checking');

  useEffect(() => {
    fetch('/api/health')
      .then((r) => setServer(r.ok ? 'ok' : 'offline'))
      .catch(() => setServer('offline'));
  }, []);

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-12 pt-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" icon={<IconBack size={18} />} onClick={() => navigate({ name: 'home' })}>
          大厅
        </Button>
      </div>
      <h1 className="mt-3 text-2xl font-semibold">设置</h1>

      <section className="clay mt-4 px-4 py-1">
        <Toggle
          label="音效"
          hint="吸附、旋转、通关提示音"
          value={settings.sound}
          onChange={(v) => setSettings({ sound: v })}
        />
        <div className="h-px bg-line" />
        <Toggle
          label="减少动效"
          hint="关闭弹出与缩放动画，适合容易眩晕的场景"
          value={settings.reduceMotion}
          onChange={(v) => setSettings({ reduceMotion: v })}
        />
        <div className="h-px bg-line" />
        <Toggle
          label="深色模式"
          hint="浅色黏土与深色黏土切换"
          value={settings.theme === 'dark'}
          onChange={(v) => setSettings({ theme: v ? 'dark' : 'light' })}
        />
      </section>

      <section className="clay mt-4 p-4">
        <label className="block text-sm font-medium" htmlFor="nickname">
          昵称
        </label>
        <p className="mt-0.5 text-xs text-muted-fg">用于局域网排行榜显示，不需要注册。</p>
        <input
          id="nickname"
          value={nickname}
          onChange={(e) => setNickname(e.target.value.slice(0, 12))}
          placeholder="给自己起个名字"
          className="mt-2 h-11 w-full rounded-[12px] border-2 border-line bg-muted px-3 text-sm outline-none focus:border-primary"
        />
      </section>

      <section className="clay mt-4 p-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-medium">局域网服务</div>
            <div className="text-xs text-muted-fg">
              {server === 'ok'
                ? '已连接，进度会同步到服务器'
                : server === 'offline'
                  ? '未连接，进度只存在本浏览器'
                  : '检测中…'}
            </div>
          </div>
          <span
            className="inline-flex items-center gap-1.5 text-xs font-medium"
            style={{ color: server === 'ok' ? 'var(--color-success)' : 'var(--color-muted-fg)' }}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: server === 'ok' ? 'var(--color-success)' : 'var(--color-muted-fg)' }}
            />
            {server === 'ok' ? '在线' : server === 'offline' ? '离线' : '…'}
          </span>
        </div>
      </section>

      <section className="clay mt-4 p-4">
        <div className="text-sm font-medium">数据</div>
        <p className="mt-0.5 text-xs text-muted-fg">清空本机所有关卡的星级与最佳成绩，不可撤销。</p>
        <div className="mt-3 flex gap-2">
          <Button
            variant={confirmReset ? 'danger' : 'ghost'}
            size="sm"
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true);
                window.setTimeout(() => setConfirmReset(false), 4000);
                return;
              }
              resetProgress('tangram');
              setConfirmReset(false);
            }}
          >
            {confirmReset ? '再点一次确认清空' : '清空进度'}
          </Button>
        </div>
      </section>

      <section className="mt-6 flex items-center gap-2 text-xs text-muted-fg">
        {settings.sound ? <IconSound size={14} /> : <IconMute size={14} />}
        <span>Tangram Arcade v0.1 · 局域网单机部署 · 无外网依赖</span>
      </section>
    </div>
  );
}
