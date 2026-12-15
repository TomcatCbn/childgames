import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { Button } from '@ui/Button';
import { GameHeader } from '@ui/GameHeader';
import { IconSound } from '@ui/icons';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import { ACTION_LABEL, ActionIcon, type ActionId } from './actions';
import { MODE_LABEL, OPP_LEVELS, buildRounds } from './levels';

type Phase = 'ready' | 'ask' | 'ok';

interface ResultInfo {
  stars: number;
  ms: number;
  steps: number;
  mistakes: number;
}

/** 预生成口令音频（scripts/gen-voice.mjs 产出，本机 Voice Studio / CosyVoice3 合成） */
const VOICE_DIR = `${import.meta.env.BASE_URL}audio/opposite/`;

function speechAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function OppositeGame({ levelId, settings, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => OPP_LEVELS.find((l) => l.id === levelId) ?? OPP_LEVELS[0],
    [levelId],
  );

  const [runId, setRunId] = useState(0);
  const rounds = useMemo(() => buildRounds(level, runId), [level, runId]);

  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('ready');
  const [wrongPick, setWrongPick] = useState<ActionId | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<ResultInfo | null>(null);

  const [clipBroken, setClipBroken] = useState(false);
  const canSpeak = useMemo(() => speechAvailable(), []);
  const soundOn = settings.sound;
  const stats = useRef({ mistakes: 0, start: Date.now() });
  const clips = useRef(new Map<ActionId, HTMLAudioElement>());
  const nextTimer = useRef<number | null>(null);
  const wrongTimer = useRef<number | null>(null);
  const msgTimer = useRef<number | null>(null);
  const done = result !== null;

  const clearTimers = () => {
    if (nextTimer.current) window.clearTimeout(nextTimer.current);
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    nextTimer.current = null;
    wrongTimer.current = null;
    msgTimer.current = null;
  };

  /** 停掉正在播的口令（预生成音频 + 兜底朗读都停） */
  const stopVoice = useCallback(() => {
    for (const a of clips.current.values()) {
      try {
        a.pause();
        a.currentTime = 0;
      } catch {
        /* 忽略 */
      }
    }
    if (speechAvailable()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* 忽略 */
      }
    }
  }, []);

  /** 兜底：浏览器自带朗读（音频文件缺失或播放失败时） */
  const speakWithTts = useCallback((text: string) => {
    if (!canSpeak || !soundOn) return;
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = 0.82;
      u.pitch = 1.15;
      const zh = synth.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith('zh'));
      if (zh) u.voice = zh;
      synth.speak(u);
    } catch {
      /* 读不出来就靠屏幕上的大字，不打断游戏 */
    }
  }, [canSpeak, soundOn]);

  /**
   * 读口令：优先播预生成音频（本机 TTS 录的童趣口令，点一下立刻出声）；
   * 文件缺失 / 解码失败 / 播放被拦时自动降级为 speechSynthesis，再不行靠屏幕大字。
   */
  const speak = useCallback(
    (id: ActionId) => {
      if (!soundOn) return;
      const text = ACTION_LABEL[id];
      stopVoice();
      if (!clipBroken) {
        try {
          let a = clips.current.get(id);
          if (!a) {
            a = new Audio(`${VOICE_DIR}${id}.wav`);
            a.preload = 'auto';
            a.addEventListener('error', () => setClipBroken(true));
            clips.current.set(id, a);
          }
          a.currentTime = 0;
          const p = a.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              setClipBroken(true);
              speakWithTts(text);
            });
          }
          return;
        } catch {
          setClipBroken(true);
        }
      }
      speakWithTts(text);
    },
    [clipBroken, soundOn, stopVoice, speakWithTts],
  );

  useEffect(() => {
    clearTimers();
    stopVoice();
    setIdx(0);
    setPhase('ready');
    setWrongPick(null);
    setMsg(null);
    setSeconds(0);
    setResult(null);
    stats.current = { mistakes: 0, start: Date.now() };
  }, [rounds, stopVoice]);

  useEffect(() => {
    if (!soundOn) stopVoice();
  }, [soundOn, stopVoice]);

  useEffect(
    () => () => {
      clearTimers();
      stopVoice();
    },
    [stopVoice],
  );

  useEffect(() => {
    if (done) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [done, rounds]);

  const finish = useCallback(() => {
    const s = stats.current;
    const ms = Math.max(1000, Date.now() - s.start);
    const stars = s.mistakes === 0 ? 3 : s.mistakes <= 2 ? 2 : 1;
    const steps = rounds.length + s.mistakes;
    setResult({ stars, ms, steps, mistakes: s.mistakes });
    sfx.win();
    haptic(40);
    onComplete({ levelId: level.id, stars, ms, steps });
  }, [level.id, onComplete, rounds.length]);

  const startRound = useCallback(() => {
    if (phase !== 'ready' || done) return;
    const r = rounds[idx];
    setPhase('ask');
    setMsg(null);
    setWrongPick(null);
    sfx.tap();
    speak(r.heard);
  }, [done, idx, phase, rounds, speak]);

  const replay = useCallback(() => {
    if (phase !== 'ask') return;
    sfx.tap();
    speak(rounds[idx].heard);
  }, [idx, phase, rounds, speak]);

  const pick = useCallback(
    (opt: ActionId) => {
      if (phase !== 'ask' || done) return;
      const r = rounds[idx];
      if (opt === r.answer) {
        setPhase('ok');
        setWrongPick(null);
        sfx.snap();
        haptic(12);
        setMsg(
          level.mode === 'opposite'
            ? `对啦！听到「${ACTION_LABEL[r.heard]}」，要做相反的「${ACTION_LABEL[r.answer]}」`
            : `对啦！听到「${ACTION_LABEL[r.heard]}」，就选「${ACTION_LABEL[r.answer]}」`,
        );
        const last = idx === rounds.length - 1;
        nextTimer.current = window.setTimeout(() => {
          if (last) {
            finish();
          } else {
            setIdx(idx + 1);
            setPhase('ready');
            setMsg(null);
          }
        }, 1100);
        return;
      }
      stats.current.mistakes += 1;
      setWrongPick(opt);
      sfx.error();
      haptic(22);
      setMsg(
        level.mode === 'opposite'
          ? `听到「${ACTION_LABEL[r.heard]}」，要做相反的动作，再想想是哪一个？`
          : `再听一遍：「${ACTION_LABEL[r.heard]}」，要选和它一样的动作`,
      );
      if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
      wrongTimer.current = window.setTimeout(() => setWrongPick(null), 520);
    },
    [done, finish, idx, level.mode, phase, rounds],
  );

  /** 键盘：1–4 选选项，空格/R 再听一次或开始。不用元素级 tabindex —— 见 README「黑圆」坑 */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key >= '1' && e.key <= '4') {
        const n = Number(e.key) - 1;
        if (phase === 'ask') {
          const opt = rounds[idx].options[n];
          if (opt) pick(opt);
        }
      } else if (e.key === ' ' || e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        if (phase === 'ready') startRound();
        else if (phase === 'ask') replay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const r = rounds[idx];
  const cols = r.options.length === 3 ? 3 : 2;
  // 预生成音频放不出来 → 退到浏览器朗读；两样都不行或声音关了 → 请大人念
  const voiceUsable = !clipBroken || canSpeak;
  const needReadAloud = !soundOn || !voiceUsable;

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <GameHeader
        title={level.name}
        badge={diffLabel(level.difficulty)}
        sub={`${MODE_LABEL[level.mode]} · 听清楚，再做动作`}
        onExit={onExit}
        right={
          <>
            <div className="num text-sm font-medium">{formatTime(seconds)}</div>
            <div className="num text-[11px] text-muted-fg">
              第 {Math.min(idx + 1, rounds.length)} / {rounds.length} 题
            </div>
          </>
        }
      />

      {phase === 'ready' ? (
        <main className="flex min-h-0 flex-1 items-center justify-center py-2">
          <div className="clay flex w-full max-w-[380px] flex-col items-center gap-3 p-5 text-center">
            <span className="emoji text-5xl">{level.mode === 'same' ? '👂' : '🙃'}</span>
            <h2 className="text-xl font-semibold">
              {level.mode === 'same' ? '听清楚，照着做' : '听清楚，做相反的'}
            </h2>
            <p className="text-sm leading-relaxed text-muted-fg">{level.tip}</p>
            <div className="num text-xs text-muted-fg">
              第 {idx + 1} / {rounds.length} 题
            </div>
            <Button size="lg" full onClick={startRound} icon={<IconSound size={20} />}>
              听口令
            </Button>
            {needReadAloud ? (
              <p className="text-[11px] leading-tight text-muted-fg">
                {soundOn
                  ? '这个浏览器读不出声音：请旁边的大人念出题目上的口令'
                  : '声音已关闭：请旁边的大人念出题目上的口令'}
              </p>
            ) : (
              <p className="text-[11px] leading-tight text-muted-fg">点按钮后会读出口令，听清楚哦</p>
            )}
          </div>
        </main>
      ) : (
        <main className="mx-auto flex min-h-0 w-full max-w-[420px] flex-1 flex-col items-center justify-center gap-2.5 py-2">
          <button
            type="button"
            onClick={replay}
            aria-label={`再听一次口令：${ACTION_LABEL[r.heard]}`}
            className="flex w-full max-w-[380px] items-center justify-center gap-3 rounded-[18px] border-2 border-primary/30 bg-primary-soft px-4 py-3 pressable"
          >
            <IconSound size={26} className="shrink-0 text-primary" />
            <span className="text-[28px] font-semibold leading-none tracking-wide">
              {ACTION_LABEL[r.heard]}
            </span>
          </button>
          <p className="text-[12px] text-muted-fg">
            点喇叭再听一次{level.mode === 'opposite' ? ' · 记住：做相反的动作' : ' · 照着做就好'}
          </p>

          <div
            className="grid w-full gap-2.5"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {r.options.map((opt, i) => {
              const right = phase === 'ok' && opt === r.answer;
              const wrong = wrongPick === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => pick(opt)}
                  disabled={phase === 'ok'}
                  aria-label={`${ACTION_LABEL[opt]}，按数字键 ${i + 1}`}
                  className={[
                    'flex flex-col items-center justify-center gap-1 rounded-[18px] border-2 bg-card px-2 py-3 pressable',
                    right
                      ? 'border-success bg-success/10'
                      : wrong
                        ? 'shake border-danger bg-danger/10'
                        : 'border-line',
                  ].join(' ')}
                  style={{ boxShadow: 'var(--shadow-clay-sm)' }}
                >
                  <ActionIcon id={opt} className={cols === 3 ? 'h-16 w-16' : 'h-[72px] w-[72px]'} />
                  <span className="text-sm font-medium leading-none">{ACTION_LABEL[opt]}</span>
                </button>
              );
            })}
          </div>

          <p
            className={[
              'min-h-[2.3em] max-w-[380px] px-1 text-center text-[12.5px] leading-tight',
              msg ? 'font-medium text-fg' : 'text-muted-fg',
            ].join(' ')}
          >
            {msg ??
              (level.mode === 'opposite' ? '听清楚口令，选相反的动作' : '听清楚口令，选一样的动作')}
          </p>
        </main>
      )}

      {result && (
        <WinOverlay
          stars={result.stars}
          title="口令全部完成！"
          stats={
            <>
              共 <span className="num font-medium text-fg">{rounds.length}</span> 题 · 用时{' '}
              <span className="num font-medium text-fg">{formatTime(Math.round(result.ms / 1000))}</span> ·{' '}
              {result.mistakes === 0 ? '一次都没选错' : `选错 ${result.mistakes} 次`}
            </>
          }
          hasNext={hasNext}
          onNext={onNext}
          onReplay={() => setRunId((n) => n + 1)}
          onExit={onExit}
        />
      )}
    </div>
  );
}
