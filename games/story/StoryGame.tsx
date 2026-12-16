import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { GameHeader } from '@ui/GameHeader';
import { IconSound } from '@ui/icons';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import { STORY_LEVELS, buildStoryDeck } from './stories';

interface ResultInfo {
  stars: number;
  ms: number;
  steps: number;
  checks: number;
  mistakes: number;
}

/** 预生成故事句子音频（scripts/gen-voice.mjs 产出，本机 Voice Studio / CosyVoice3 合成） */
const VOICE_DIR = `${import.meta.env.BASE_URL}audio/story/`;

function speechAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function StoryGame({ levelId, settings, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => STORY_LEVELS.find((l) => l.id === levelId) ?? STORY_LEVELS[0],
    [levelId],
  );
  const n = level.panels.length;

  const [runId, setRunId] = useState(0);
  const deck = useMemo(() => buildStoryDeck(level, runId), [level, runId]);
  const byUid = useMemo(() => new Map(deck.map((c) => [c.uid, c])), [deck]);

  const [slots, setSlots] = useState<(string | null)[]>(() => Array<string | null>(n).fill(null));
  const [pool, setPool] = useState<string[]>(() => deck.map((c) => c.uid));
  const [wrongSlots, setWrongSlots] = useState<number[]>([]);
  const [checking, setChecking] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<ResultInfo | null>(null);
  const [captionNote, setCaptionNote] = useState<string | null>(null);
  const [clipBroken, setClipBroken] = useState(false);

  const stats = useRef({ mistakes: 0, checks: 0, start: Date.now() });
  const verifyTimer = useRef<number | null>(null);
  const returnTimer = useRef<number | null>(null);
  const msgTimer = useRef<number | null>(null);
  const clipRef = useRef<HTMLAudioElement | null>(null);
  const done = result !== null;

  const clearTimers = () => {
    if (verifyTimer.current) window.clearTimeout(verifyTimer.current);
    if (returnTimer.current) window.clearTimeout(returnTimer.current);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    verifyTimer.current = null;
    returnTimer.current = null;
    msgTimer.current = null;
  };

  const say = useCallback((text: string, ms = 3400) => {
    setMsg(text);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(null), ms);
  }, []);

  /** 停掉正在播的故事朗读（预生成音频 + 兜底朗读都停） */
  const stopVoice = useCallback(() => {
    const a = clipRef.current;
    if (a) {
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

  /** 兜底：浏览器自带朗读（音频文件缺失 / 播放失败时） */
  const speakWithTts = useCallback((text: string) => {
    if (!speechAvailable()) {
      setCaptionNote('这个浏览器读不出声音：请身边的大人读一读。');
      return;
    }
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'zh-CN';
      u.rate = 0.85;
      u.pitch = 1.12;
      const zh = synth.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith('zh'));
      if (zh) u.voice = zh;
      synth.speak(u);
    } catch {
      setCaptionNote('读不出声音：请身边的大人读一读。');
    }
  }, []);

  /**
   * 读故事句子：优先播预生成音频（本机 TTS 统一音色）；文件缺失 / 播放被拦时
   * 自动降级为 speechSynthesis，再不行请身边的大人读。
   */
  const readCaption = useCallback(() => {
    if (!settings.sound) {
      setCaptionNote('声音关着：点右上角的小齿轮打开声音，或者请身边的大人读一读。');
      return;
    }
    setCaptionNote(null);
    stopVoice();
    const text = level.caption;
    if (!clipBroken) {
      try {
        let a = clipRef.current;
        if (!a) {
          a = new Audio(`${VOICE_DIR}${level.id}.wav`);
          a.preload = 'auto';
          a.addEventListener('error', () => setClipBroken(true));
          clipRef.current = a;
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
  }, [clipBroken, level.caption, level.id, settings.sound, stopVoice, speakWithTts]);

  useEffect(() => {
    clearTimers();
    stopVoice();
    setSlots(Array<string | null>(n).fill(null));
    setPool(deck.map((c) => c.uid));
    setWrongSlots([]);
    setChecking(false);
    setMsg(null);
    setSeconds(0);
    setResult(null);
    setCaptionNote(null);
    stats.current = { mistakes: 0, checks: 0, start: Date.now() };
  }, [deck, n, stopVoice]);

  useEffect(
    () => () => {
      clearTimers();
      stopVoice();
    },
    [stopVoice],
  );

  useEffect(() => {
    if (!settings.sound) stopVoice();
  }, [settings.sound, stopVoice]);

  useEffect(() => {
    if (done) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [done, deck]);

  const finish = useCallback(() => {
    const s = stats.current;
    const ms = Math.max(1000, Date.now() - s.start);
    const stars = s.mistakes === 0 ? 3 : s.mistakes <= 2 ? 2 : 1;
    const steps = n + Math.max(0, s.checks - 1) + s.mistakes;
    setResult({ stars, ms, steps, checks: s.checks, mistakes: s.mistakes });
    sfx.win();
    haptic(40);
    onComplete({ levelId: level.id, stars, ms, steps });
  }, [level.id, n, onComplete]);

  const verify = useCallback(
    (filled: string[]) => {
      const wrongIdx: number[] = [];
      filled.forEach((uid, i) => {
        const c = byUid.get(uid);
        if (!c || c.pos !== i) wrongIdx.push(i);
      });
      stats.current.checks += 1;

      if (wrongIdx.length === 0) {
        finish();
        readCaption();
        return;
      }

      stats.current.mistakes += wrongIdx.length;
      setWrongSlots(wrongIdx);
      setChecking(false);
      sfx.error();
      haptic(24);
      say(`有 ${wrongIdx.length} 张图卡位置放反啦，红色的卡片回到下面，再看看谁先谁后`);

      returnTimer.current = window.setTimeout(() => {
        const nextSlots: (string | null)[] = filled.map((uid, i) => (wrongIdx.includes(i) ? null : uid));
        const back = wrongIdx.map((i) => filled[i]);
        setSlots(nextSlots);
        setPool((p) => [...p, ...back]);
        setWrongSlots([]);
      }, 780);
    },
    [byUid, finish, readCaption, say],
  );

  const place = useCallback(
    (uid: string) => {
      if (done || checking) return;
      const slotIdx = slots.findIndex((s) => s === null);
      if (slotIdx < 0) return;
      const nextSlots = slots.slice();
      nextSlots[slotIdx] = uid;
      setSlots(nextSlots);
      setPool((p) => p.filter((x) => x !== uid));
      setMsg(null);
      sfx.tap();
      haptic(6);
      if (nextSlots.every((s) => s !== null)) {
        setChecking(true);
        verifyTimer.current = window.setTimeout(() => verify(nextSlots as string[]), 420);
      }
    },
    [checking, done, slots, verify],
  );

  const takeBack = useCallback(
    (slotIdx: number) => {
      if (done || checking) return;
      const uid = slots[slotIdx];
      if (!uid) return;
      const nextSlots = slots.slice();
      nextSlots[slotIdx] = null;
      setSlots(nextSlots);
      setPool((p) => [...p, uid]);
      setMsg(null);
      sfx.tap();
    },
    [checking, done, slots],
  );

  const placedCount = slots.filter(Boolean).length;

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <GameHeader
        title={level.name}
        badge={diffLabel(level.difficulty)}
        sub={`${n} 张图卡 · 排一排，讲一讲`}
        onExit={onExit}
        right={
          <>
            <div className="num text-sm font-medium">{formatTime(seconds)}</div>
            <div className="num text-[11px] text-muted-fg">
              放了 {placedCount} / {n} 张
            </div>
          </>
        }
      />

      <main className="mx-auto flex min-h-0 w-full max-w-[400px] flex-1 flex-col justify-center gap-3 py-2">
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
        >
          {slots.map((uid, i) => {
            const card = uid ? byUid.get(uid) : null;
            const wrong = wrongSlots.includes(i);
            const nextEmpty = slots.findIndex((s) => s === null) === i;
            return (
              <button
                key={i}
                type="button"
                onClick={() => takeBack(i)}
                aria-label={
                  card ? `第 ${i + 1} 张：${card.emoji}，点一下拿回` : `第 ${i + 1} 个空格`
                }
                className={[
                  'relative flex aspect-square items-center justify-center rounded-[16px] border-2 pressable',
                  wrong
                    ? 'shake border-danger bg-danger/10'
                    : card
                      ? 'border-line bg-card'
                      : nextEmpty
                        ? 'border-dashed border-primary bg-primary-soft/60'
                        : 'border-dashed border-line bg-muted/50',
                ].join(' ')}
              >
                <span className="num absolute left-1.5 top-1 text-[10px] font-medium text-muted-fg">
                  {i + 1}
                </span>
                {card ? (
                  <span className="emoji pop-in text-[36px]">{card.emoji}</span>
                ) : nextEmpty ? (
                  <span className="text-[11px] font-medium text-primary">放这里</span>
                ) : null}
              </button>
            );
          })}
        </div>

        <p
          className={[
            'min-h-[2.4em] px-1 text-center text-[12.5px] leading-tight',
            msg ? 'font-medium text-fg' : 'text-muted-fg',
          ].join(' ')}
        >
          {msg ?? level.tip}
        </p>

        <div className="flex min-h-[84px] flex-wrap items-center justify-center gap-2 rounded-[18px] border-2 border-line bg-muted/70 p-2.5">
          {pool.length === 0 ? (
            <span className="py-3 text-sm text-muted-fg">
              {checking ? '看看排得对不对…' : '图卡都放上去啦'}
            </span>
          ) : (
            pool.map((uid) => {
              const card = byUid.get(uid);
              if (!card) return null;
              return (
                <button
                  key={uid}
                  type="button"
                  onClick={() => place(uid)}
                  disabled={checking || done}
                  aria-label={`图卡 ${card.emoji}，点一下放进下一个空格`}
                  className="emoji flex h-[66px] w-[66px] items-center justify-center rounded-[16px] border-2 border-line bg-card text-[38px] pressable disabled:opacity-50"
                  style={{ boxShadow: 'var(--shadow-clay-sm)' }}
                >
                  {card.emoji}
                </button>
              );
            })
          )}
        </div>
      </main>

      {result && (
        <WinOverlay
          stars={result.stars}
          title="故事排好啦！"
          stats={
            <>
              检查了 <span className="num font-medium text-fg">{result.checks}</span> 次 · 用时{' '}
              <span className="num font-medium text-fg">{formatTime(Math.round(result.ms / 1000))}</span>
              <span className="mt-2 block rounded-[12px] bg-muted px-3 py-2 text-left text-[13px] leading-snug text-fg">
                {level.caption}
              </span>
              <span className="mt-2 block text-center">
                <button
                  type="button"
                  onClick={readCaption}
                  aria-label={`听一听故事：${level.caption}`}
                  className="pressable inline-flex h-8 items-center gap-1.5 rounded-full border-2 border-secondary/25 bg-secondary-soft px-3 text-xs font-medium text-secondary"
                >
                  <IconSound size={14} />
                  听一听
                </button>
              </span>
              <span className="mt-1.5 block text-[12px] text-muted-fg">
                {captionNote ?? '把故事讲给身边的大人听吧'}
              </span>
            </>
          }
          hasNext={hasNext}
          onNext={onNext}
          onReplay={() => setRunId((x) => x + 1)}
          onExit={onExit}
        />
      )}
    </div>
  );
}
