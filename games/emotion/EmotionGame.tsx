import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { GameHeader } from '@ui/GameHeader';
import { IconSound } from '@ui/icons';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import {
  EMOTIONS,
  EMOTION_LABEL,
  EMOTION_LEVELS,
  type EmotionId,
} from './content';
import { EmotionFace } from './faces';

interface ResultInfo {
  stars: number;
  ms: number;
  steps: number;
  mistakes: number;
}

type Phase = 'feel' | 'act';

export function EmotionGame({ levelId, settings, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => EMOTION_LEVELS.find((l) => l.id === levelId) ?? EMOTION_LEVELS[0],
    [levelId],
  );
  const rounds = level.rounds;
  const hasActAny = useMemo(() => rounds.some((r) => Boolean(r.choices)), [rounds]);

  const [runId, setRunId] = useState(0);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('feel');
  const [locked, setLocked] = useState(false);
  const [chosenFeel, setChosenFeel] = useState<EmotionId | null>(null);
  const [wrongFeel, setWrongFeel] = useState<EmotionId | null>(null);
  const [wrongAct, setWrongAct] = useState<number | null>(null);
  const [goodAct, setGoodAct] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<ResultInfo | null>(null);

  const stats = useRef({ mistakes: 0, steps: 0, start: Date.now() });
  const roundWrong = useRef(0);
  const nextTimer = useRef<number | null>(null);
  const wrongTimer = useRef<number | null>(null);
  const msgTimer = useRef<number | null>(null);
  const done = result !== null;

  const round = rounds[Math.min(idx, rounds.length - 1)];

  const clearTimers = () => {
    if (nextTimer.current) window.clearTimeout(nextTimer.current);
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    nextTimer.current = null;
    wrongTimer.current = null;
    msgTimer.current = null;
  };

  const say = useCallback((text: string, ms = 3800) => {
    setMsg(text);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(null), ms);
  }, []);

  useEffect(() => {
    clearTimers();
    setIdx(0);
    setPhase('feel');
    setLocked(false);
    setChosenFeel(null);
    setWrongFeel(null);
    setWrongAct(null);
    setGoodAct(null);
    setMsg(null);
    setSeconds(0);
    setResult(null);
    roundWrong.current = 0;
    stats.current = { mistakes: 0, steps: 0, start: Date.now() };
  }, [level, runId, rounds]);

  useEffect(
    () => () => {
      clearTimers();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    },
    [],
  );

  useEffect(() => {
    if (done) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [done, level, runId]);

  const speak = useCallback(
    (text: string) => {
      if (!settings.sound) {
        say('声音关着：请点右上角的小齿轮打开声音，或者请旁边的大人念一念。');
        return;
      }
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        say('这个浏览器读不出声音：请旁边的大人念给他听。');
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
        say('读不出声音：请旁边的大人念给他听。');
      }
    },
    [settings.sound, say],
  );

  const finish = useCallback(() => {
    const s = stats.current;
    const ms = Math.max(1000, Date.now() - s.start);
    const stars = s.mistakes === 0 ? 3 : s.mistakes <= 2 ? 2 : 1;
    setResult({ stars, ms, steps: s.steps, mistakes: s.mistakes });
    sfx.win();
    haptic(40);
    onComplete({ levelId: level.id, stars, ms, steps: s.steps });
  }, [level.id, onComplete]);

  const goNext = (fromIdx: number) => {
    if (fromIdx >= rounds.length - 1) {
      finish();
      return;
    }
    const ni = fromIdx + 1;
    setIdx(ni);
    setPhase('feel');
    setLocked(false);
    setChosenFeel(null);
    setWrongFeel(null);
    setWrongAct(null);
    setGoodAct(null);
    setMsg(null);
    roundWrong.current = 0;
  };

  const pickFeel = (id: EmotionId) => {
    if (done || locked || phase !== 'feel') return;
    stats.current.steps += 1;
    if (id === round.feeling) {
      setLocked(true);
      setChosenFeel(id);
      setWrongFeel(null);
      sfx.snap();
      haptic(12);
      setMsg(round.goodFeedback);
      const at = idx;
      if (round.choices) {
        nextTimer.current = window.setTimeout(() => {
          setPhase('act');
          setLocked(false);
          setMsg(null);
          setGoodAct(null);
          setWrongAct(null);
        }, 1200);
      } else {
        nextTimer.current = window.setTimeout(() => goNext(at), 1500);
      }
      return;
    }
    stats.current.mistakes += 1;
    roundWrong.current += 1;
    setWrongFeel(id);
    sfx.tap();
    haptic(8);
    if (roundWrong.current >= 2) {
      say(`提示：${round.hint}`, 4400);
    } else {
      say('再看看发生了什么事：他心里可能是什么感觉呢？');
    }
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    wrongTimer.current = window.setTimeout(() => setWrongFeel(null), 560);
  };

  const pickAct = (i: number) => {
    if (done || locked || phase !== 'act' || goodAct !== null) return;
    const ch = round.choices?.[i];
    if (!ch) return;
    stats.current.steps += 1;
    if (ch.good) {
      setLocked(true);
      setGoodAct(i);
      setWrongAct(null);
      sfx.snap();
      haptic(12);
      setMsg(`这个办法真暖心！${ch.feedback}`);
      const at = idx;
      nextTimer.current = window.setTimeout(() => goNext(at), 1400);
      return;
    }
    setWrongAct(i);
    sfx.tap();
    haptic(8);
    say(`嗯……${ch.feedback} 再想一想，怎样做他会好受一点？`, 4400);
    if (wrongTimer.current) window.clearTimeout(wrongTimer.current);
    wrongTimer.current = window.setTimeout(() => setWrongAct(null), 560);
  };

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <GameHeader
        title={level.name}
        badge={diffLabel(level.difficulty)}
        sub={hasActAny ? '猜心情，再想办法' : '猜猜他现在的心情'}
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

      <main className="mx-auto flex min-h-0 w-full max-w-[400px] flex-1 flex-col items-center justify-center gap-2.5 py-1">
        <div className="clay-sm w-full rounded-[20px] px-4 py-3 text-center">
          <div aria-hidden="true" className="emoji text-[42px] leading-none">
            {round.scene}
          </div>
          <p className="mt-2 text-[15px] font-medium leading-snug">{round.story}</p>
          <button
            type="button"
            onClick={() => speak(round.story)}
            aria-label={`听一听故事：${round.story}`}
            className="pressable mt-2 inline-flex h-8 items-center gap-1.5 rounded-full border-2 border-secondary/25 bg-secondary-soft px-3 text-xs font-medium text-secondary"
          >
            <IconSound size={14} />
            听一听
          </button>
        </div>

        <p className="text-center text-[15px] font-semibold leading-tight">
          {phase === 'feel' ? '他现在是什么心情？' : '如果是你，会怎么做？'}
        </p>

        {phase === 'feel' ? (
          <div className="grid w-full max-w-[360px] grid-cols-4 gap-2">
            {EMOTIONS.map((id) => {
              const isWrong = wrongFeel === id;
              const isGood = chosenFeel === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={`选「${EMOTION_LABEL[id]}」`}
                  disabled={locked || done}
                  onClick={() => pickFeel(id)}
                  className={[
                    'pressable flex flex-col items-center gap-1 rounded-[16px] border-2 py-2 disabled:opacity-70',
                    isGood
                      ? 'border-success bg-success/10'
                      : isWrong
                        ? 'shake border-accent bg-accent/10'
                        : 'border-line bg-card',
                  ].join(' ')}
                >
                  <EmotionFace id={id} className={['h-[54px] w-[54px]', isGood ? 'pop-in' : ''].join(' ')} />
                  <span className="text-[12px] font-medium leading-none">{EMOTION_LABEL[id]}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex w-full max-w-[360px] flex-col gap-2">
            {round.choices?.map((ch, i) => {
              const isWrong = wrongAct === i;
              const isGood = goodAct === i;
              return (
                <button
                  key={`${i}:${ch.text}`}
                  type="button"
                  aria-label={`选办法：${ch.text}`}
                  disabled={locked || goodAct !== null || done}
                  onClick={() => pickAct(i)}
                  className={[
                    'pressable flex items-center gap-2.5 rounded-[16px] border-2 px-3 py-2.5 text-left disabled:opacity-70',
                    isGood
                      ? 'border-success bg-success/10'
                      : isWrong
                        ? 'shake border-accent bg-accent/10'
                        : 'border-line bg-card',
                  ].join(' ')}
                >
                  <span aria-hidden="true" className="emoji shrink-0 text-[26px] leading-none">
                    {ch.emoji}
                  </span>
                  <span className="text-[13.5px] font-medium leading-snug">{ch.text}</span>
                </button>
              );
            })}
          </div>
        )}

        <p
          className={[
            'min-h-[2.6em] max-w-[360px] px-1 text-center text-[12.5px] leading-tight',
            msg ? 'font-medium text-fg' : 'text-muted-fg',
          ].join(' ')}
        >
          {msg ?? level.tip}
        </p>
      </main>

      {result && (
        <WinOverlay
          stars={result.stars}
          title="你是暖心小管家！"
          stats={
            <>
              共 <span className="num font-medium text-fg">{rounds.length}</span> 题 · 用时{' '}
              <span className="num font-medium text-fg">{formatTime(Math.round(result.ms / 1000))}</span> ·{' '}
              {result.mistakes === 0 ? '一次就懂了他的心情' : `多想了想 ${result.mistakes} 次`}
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
