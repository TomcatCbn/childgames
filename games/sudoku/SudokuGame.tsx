import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { Button, IconButton } from '@ui/Button';
import { IconBack, IconBulb, IconCheck, IconClose, IconRefresh } from '@ui/icons';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import raw from './levels.json';
import { Shape, paletteOf, symbolLabel } from './symbols';
import {
  CELLS,
  PEERS,
  blankBoard,
  bestHint,
  boxOf,
  colOf,
  conflictSet,
  emptyCount,
  hintText,
  isGiven,
  isSolved,
  rowOf,
  wrongCells,
  type Board,
} from './grid';

export interface SudokuLevel {
  id: string;
  name: string;
  difficulty: number;
  palette: string;
  tip: string;
  givens: number[];
  solution: number[];
  blanks: number;
  parSteps: number;
  parTimeSec: number;
}

const LEVELS = (raw as unknown as { levels: SudokuLevel[] }).levels;

/** 4 个 2×2 小宫各自的格子下标（画粗宫线用） */
const BOXES: number[][] = Array.from({ length: 4 }, (_, b) =>
  Array.from({ length: CELLS }, (_, i) => i).filter((i) => boxOf(i) === b),
);

export function SudokuGame({ levelId, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => LEVELS.find((l) => l.id === levelId) ?? LEVELS[0],
    [levelId],
  );
  const symbols = useMemo(() => paletteOf(level.palette), [level.palette]);

  const [runId, setRunId] = useState(0);
  const [board, setBoard] = useState<Board>(() => blankBoard(level.givens));
  const [sel, setSel] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [flashAt, setFlashAt] = useState<number | null>(null);
  const [wrongMark, setWrongMark] = useState<number[]>([]);
  const [result, setResult] = useState<{ stars: number; ms: number; steps: number } | null>(null);

  const done = result !== null;
  /** 步数/失误/提示只用于算星，用 ref 存，避免异步 setState 读到旧值 */
  const stats = useRef({ steps: 0, mistakes: 0, hints: 0, start: 0 });

  const msgTimer = useRef<number | null>(null);
  const say = useCallback((text: string, ms = 2800) => {
    setMsg(text);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(null), ms);
  }, []);

  useEffect(() => {
    setBoard(blankBoard(level.givens));
    stats.current = { steps: 0, mistakes: 0, hints: 0, start: Date.now() };
    setSeconds(0);
    setResult(null);
    setSel(null);
    setPicked(null);
    setMsg(null);
    setFlashAt(null);
    setWrongMark([]);
  }, [level, runId]);

  useEffect(
    () => () => {
      if (msgTimer.current) window.clearTimeout(msgTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (done) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [done, level, runId]);

  useEffect(() => {
    if (flashAt === null) return;
    const t = window.setTimeout(() => setFlashAt(null), 420);
    return () => window.clearTimeout(t);
  }, [flashAt]);

  useEffect(() => {
    if (wrongMark.length === 0) return;
    const t = window.setTimeout(() => setWrongMark([]), 2400);
    return () => window.clearTimeout(t);
  }, [wrongMark]);

  const conflicts = useMemo(() => conflictSet(board), [board]);
  const left = emptyCount(board);
  const canErase = sel !== null && !isGiven(level.givens, sel) && board[sel] !== null;

  const finish = useCallback(() => {
    const s = stats.current;
    const ms = Math.max(1000, Date.now() - s.start);
    const stars = s.hints === 0 && s.mistakes === 0 ? 3 : s.hints + s.mistakes <= 2 ? 2 : 1;
    setResult({ stars, ms, steps: s.steps });
    sfx.win();
    haptic(40);
    onComplete({ levelId: level.id, stars, ms, steps: s.steps });
  }, [level.id, onComplete]);

  const place = useCallback(
    (i: number, v: number) => {
      if (done || isGiven(level.givens, i)) return;
      const next = board.slice();
      const clearing = next[i] === v;
      next[i] = clearing ? null : v;
      setBoard(next);
      setWrongMark((w) => (w.includes(i) ? w.filter((x) => x !== i) : w));

      if (clearing) {
        sfx.tap();
        return;
      }

      const s = stats.current;
      s.steps += 1;
      const repeated = conflictSet(next).has(i);
      if (!repeated) {
        sfx.pick();
        haptic(8);
      } else {
        s.mistakes += 1;
        sfx.error();
        haptic(24);
      }

      if (isSolved(next)) {
        finish();
        return;
      }
      if (repeated) say('这里有重复：同一行、同一列、同一个方格里，图形不能一样');
    },
    [board, done, finish, level.givens, say],
  );

  const tapCell = useCallback(
    (i: number) => {
      if (done) return;
      if (isGiven(level.givens, i)) {
        setSel(i);
        return;
      }
      if (picked !== null) {
        place(i, picked);
        setSel(null);
        return;
      }
      setSel(i);
    },
    [done, level.givens, picked, place],
  );

  const tapSymbol = useCallback(
    (v: number) => {
      if (done) return;
      if (sel !== null && !isGiven(level.givens, sel)) {
        place(sel, v);
        setSel(null);
        setPicked(v);
        return;
      }
      setSel(null);
      setPicked(v);
    },
    [done, level.givens, place, sel],
  );

  const erase = useCallback(() => {
    if (done) return;
    if (sel === null) {
      say('先点一下要擦掉的格子');
      return;
    }
    if (isGiven(level.givens, sel)) {
      say('灰色格子是题目给的图形，不能改');
      return;
    }
    if (board[sel] === null) return;
    const next = board.slice();
    next[sel] = null;
    setBoard(next);
    sfx.tap();
    haptic(8);
  }, [board, done, level.givens, say, sel]);

  const doHint = useCallback(() => {
    if (done) return;
    const h = bestHint(board);
    if (!h) return;
    const next = board.slice();
    next[h.idx] = h.sym;
    setBoard(next);
    setPicked(null);
    setSel(h.idx);
    setFlashAt(h.idx);
    setWrongMark((w) => w.filter((x) => x !== h.idx));
    stats.current.hints += 1;
    stats.current.steps += 1;
    sfx.hint();

    if (isSolved(next)) {
      finish();
      return;
    }
    say(hintText(h, symbolLabel(symbols[h.sym])), 4000);
  }, [board, done, finish, say, symbols]);

  const doCheck = useCallback(() => {
    if (done) return;
    const wrong = wrongCells(board, level.solution);
    if (wrong.length > 0) {
      setWrongMark(wrong);
      sfx.error();
      say(`有 ${wrong.length} 格放错了，红色的地方再想想`, 3500);
      return;
    }
    sfx.snap();
    const empty = emptyCount(board);
    say(empty > 0 ? `目前放下的都对，还差 ${empty} 格` : '全部填对了！');
  }, [board, done, level.solution, say]);

  /** 键盘：1–4 选图形，0/退格擦掉，H 提示。不用 tabindex —— 见 README 的「黑圆」坑 */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key >= '1' && e.key <= '4') {
        e.preventDefault();
        tapSymbol(Number(e.key) - 1);
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        erase();
      } else if (e.key === 'h' || e.key === 'H') {
        doHint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doHint, erase, tapSymbol]);

  const cellClass = (i: number) => {
    const given = isGiven(level.givens, i);
    const bad = conflicts.has(i);
    const wrong = wrongMark.includes(i);
    const isSel = sel === i;
    const near = sel !== null && sel !== i && PEERS[sel].includes(i);
    const tone = bad || wrong
      ? 'border-danger bg-danger/10'
      : isSel
        ? 'border-secondary bg-secondary-soft'
        : near
          ? 'border-line bg-secondary-soft/45'
          : given
            ? 'border-line bg-line'
            : 'border-line bg-card';
    return [
      'relative flex aspect-square items-center justify-center rounded-[10px] border-2',
      'transition-colors duration-150',
      tone,
    ].join(' ');
  };

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <header className="flex items-start gap-2">
        <IconButton label="退出本关" onClick={onExit}>
          <IconBack size={18} />
        </IconButton>
        <div className="min-w-0 flex-1 pt-1">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-lg font-semibold leading-tight">{level.name}</h1>
            <span className="shrink-0 rounded-full bg-secondary-soft px-2 py-0.5 text-[11px] font-medium text-secondary">
              {diffLabel(level.difficulty)}
            </span>
          </div>
          <p className="truncate text-[12px] text-muted-fg">四宫格 · 行、列、小方格都不能重复</p>
        </div>
        <div className="shrink-0 pt-0.5 text-right">
          <div className="num text-sm font-medium">{formatTime(seconds)}</div>
          <div className="num text-[11px] text-muted-fg">剩 {left} 格</div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row md:items-center md:justify-center md:gap-10">
        <main className="flex flex-1 flex-col items-center justify-center gap-2 py-2 md:flex-none">
        <div
          className="grid grid-cols-2 gap-2 rounded-[22px] border-[3px] border-line bg-card p-2"
          style={{ width: 'min(94vw, 50vh, 420px)' }}
        >
          {BOXES.map((cells, b) => (
            <div key={b} className="grid grid-cols-2 gap-1.5 rounded-[14px] bg-muted p-1.5">
              {cells.map((i) => {
                const v = board[i];
                const label = v === null ? '空' : symbolLabel(symbols[v]);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => tapCell(i)}
                    className={cellClass(i)}
                    aria-label={`第 ${rowOf(i) + 1} 行第 ${colOf(i) + 1} 列，${label}`}
                  >
                    {v !== null && (
                      <Shape
                        id={symbols[v]}
                        className={[
                          'h-[76%] w-[76%]',
                          flashAt === i ? 'pop-in' : '',
                          picked !== null && picked === v && sel !== i ? 'opacity-40' : '',
                        ].join(' ')}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <p
          className={[
            'max-w-[420px] px-1 text-center text-[12.5px] leading-tight',
            msg ? 'font-medium text-fg' : 'text-muted-fg',
          ].join(' ')}
        >
          {msg ?? level.tip}
        </p>
        </main>

        <div className="flex flex-col items-center gap-2 md:justify-center">
          <div className="flex items-center justify-center gap-2">
            {symbols.map((id, v) => (
              <button
                key={id}
                type="button"
                onClick={() => tapSymbol(v)}
                aria-label={`选${symbolLabel(id)}`}
                aria-pressed={picked === v}
                className={[
                  'flex h-14 w-14 items-center justify-center rounded-[18px] border-2 pressable',
                  picked === v ? 'border-secondary bg-secondary-soft' : 'border-line bg-card',
                ].join(' ')}
              >
                <Shape id={id} className="h-9 w-9" />
              </button>
            ))}
            <button
              type="button"
              onClick={erase}
              aria-label="橡皮擦，擦掉选中的格子"
              className={[
                'flex h-14 w-12 flex-col items-center justify-center gap-0.5 rounded-[18px] border-2 pressable',
                canErase
                  ? 'border-secondary bg-secondary-soft text-secondary'
                  : 'border-line bg-card text-muted-fg',
              ].join(' ')}
            >
              <IconClose size={16} />
              <span className="text-[9px] leading-none">擦掉</span>
            </button>
          </div>

          <div className="flex items-center justify-center gap-2 pb-2 pt-1">
            <Button variant="soft" size="sm" onClick={doCheck} icon={<IconCheck size={16} />}>
              检查
            </Button>
            <Button variant="soft" size="sm" onClick={doHint} icon={<IconBulb size={16} />}>
              提示
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRunId((n) => n + 1)}
              icon={<IconRefresh size={16} />}
            >
              重来
            </Button>
          </div>
        </div>
      </div>

      {result && (
        <WinOverlay
          stars={result.stars}
          title="全填对了"
          stats={
            <>
              用时{' '}
              <span className="num font-medium text-fg">
                {formatTime(Math.round(result.ms / 1000))}
              </span>{' '}
              · 放了 <span className="num font-medium text-fg">{result.steps}</span> 次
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
