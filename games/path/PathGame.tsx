import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import { Button } from '@ui/Button';
import { GameHeader } from '@ui/GameHeader';
import { sfx, haptic } from '@platform/audio';
import { formatTime } from '@ui/format';
import { WinOverlay } from '@ui/WinOverlay';
import { diffLabel } from '@ui/difficulty';
import {
  DIRS,
  DIR_ARROW,
  DIR_LABEL,
  DX,
  DY,
  PATH_LEVELS,
  isWall,
  type Dir,
  type PathLevel,
} from './content';

interface ResultInfo {
  stars: number;
  ms: number;
  steps: number;
  mistakes: number;
}

const STEP_MS = 320;

export function PathGame({ levelId, onComplete, onExit, onNext, hasNext }: GameProps) {
  const level = useMemo(
    () => PATH_LEVELS.find((l) => l.id === levelId) ?? PATH_LEVELS[0],
    [levelId],
  );

  const [runId, setRunId] = useState(0);
  const [pos, setPos] = useState({ x: level.start[0], y: level.start[1] });
  const [cmds, setCmds] = useState<Dir[]>([]);
  const [running, setRunning] = useState(false);
  const [cursor, setCursor] = useState(-1);
  const [badAt, setBadAt] = useState<number | null>(null);
  const [bump, setBump] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<ResultInfo | null>(null);

  const stats = useRef({ mistakes: 0, steps: 0, start: Date.now() });
  const timers = useRef<number[]>([]);
  const msgTimer = useRef<number | null>(null);
  const bumpTimer = useRef<number | null>(null);
  const done = result !== null;

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    if (bumpTimer.current) window.clearTimeout(bumpTimer.current);
    msgTimer.current = null;
    bumpTimer.current = null;
  };

  const say = useCallback((text: string, ms = 3600) => {
    setMsg(text);
    if (msgTimer.current) window.clearTimeout(msgTimer.current);
    msgTimer.current = window.setTimeout(() => setMsg(null), ms);
  }, []);

  useEffect(() => {
    clearTimers();
    setPos({ x: level.start[0], y: level.start[1] });
    setCmds([]);
    setRunning(false);
    setCursor(-1);
    setBadAt(null);
    setBump(false);
    setMsg(null);
    setSeconds(0);
    setResult(null);
    stats.current = { mistakes: 0, steps: 0, start: Date.now() };
  }, [level, runId]);

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (done) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [done, level, runId]);

  const bounce = () => {
    setBump(true);
    if (bumpTimer.current) window.clearTimeout(bumpTimer.current);
    bumpTimer.current = window.setTimeout(() => setBump(false), 480);
  };

  const resetRun = () => {
    setPos({ x: level.start[0], y: level.start[1] });
    setCursor(-1);
    setBadAt(null);
    setMsg(null);
  };

  const add = (d: Dir) => {
    if (running || done) return;
    if (cmds.length >= 30) return;
    setCmds([...cmds, d]);
    resetRun();
    sfx.tap();
    haptic(5);
  };

  const undo = () => {
    if (running || done || cmds.length === 0) return;
    setCmds(cmds.slice(0, -1));
    resetRun();
    sfx.tap();
    haptic(5);
  };

  const clearAll = () => {
    if (running || done || cmds.length === 0) return;
    setCmds([]);
    resetRun();
    sfx.tap();
  };

  const finish = useCallback(
    (steps: number) => {
      const s = stats.current;
      const ms = Math.max(1000, Date.now() - s.start);
      const stars = s.mistakes === 0 ? 3 : s.mistakes <= 2 ? 2 : 1;
      setResult({ stars, ms, steps, mistakes: s.mistakes });
      sfx.win();
      haptic(40);
      onComplete({ levelId: level.id, stars, ms, steps });
    },
    [level.id, onComplete],
  );

  const run = () => {
    if (running || done) return;
    if (cmds.length === 0) {
      say('先点方向按钮，给机器人排一条路，再按「出发」哦。');
      sfx.tap();
      return;
    }
    clearTimers();
    setRunning(true);
    setMsg(null);
    setBadAt(null);
    setCursor(-1);
    const startPos = { x: level.start[0], y: level.start[1] };
    setPos(startPos);

    let cur = startPos;
    const walk = (i: number) => {
      if (i >= cmds.length) {
        setRunning(false);
        setCursor(-1);
        return;
      }
      setCursor(i);
      const d = cmds[i];
      const nx = cur.x + DX[d];
      const ny = cur.y + DY[d];
      const blocked =
        nx < 0 || ny < 0 || nx >= level.size || ny >= level.size || isWall(level, nx, ny);
      if (blocked) {
        stats.current.mistakes += 1;
        setBadAt(i);
        setRunning(false);
        setCursor(-1);
        sfx.error();
        haptic(20);
        bounce();
        say('哎呀，撞到墙啦！看看哪一步走错了：点「退一步」改一改，或者「清空」重新排。', 4600);
        return;
      }
      cur = { x: nx, y: ny };
      setPos(cur);
      if (nx === level.goal[0] && ny === level.goal[1]) {
        sfx.snap();
        haptic(12);
        timers.current.push(
          window.setTimeout(() => {
            setRunning(false);
            setCursor(-1);
            finish(cmds.length);
          }, 460),
        );
        return;
      }
      sfx.tap();
      haptic(4);
      timers.current.push(window.setTimeout(() => walk(i + 1), STEP_MS));
    };
    timers.current.push(window.setTimeout(() => walk(0), 180));
  };

  const cellClass = (x: number, y: number, wall: boolean, goal: boolean) =>
    [
      'relative flex items-center justify-center rounded-[12px] border-2 text-[26px] leading-none',
      wall
        ? 'border-[#cbd5e1] bg-[#e2e8f0]'
        : goal
          ? 'border-success/40 bg-success/10'
          : 'border-line bg-card',
    ].join(' ');

  const boardWidth =
    level.size <= 3 ? 'max-w-[236px]' : level.size === 4 ? 'max-w-[286px]' : 'max-w-[310px]';

  return (
    <div className="relative mx-auto flex h-full w-full max-w-lg flex-col md:max-w-3xl">
      <GameHeader
        title={level.name}
        badge={diffLabel(level.difficulty)}
        sub="先排好方向指令，再按「出发」"
        onExit={onExit}
        right={
          <>
            <div className="num text-sm font-medium">{formatTime(seconds)}</div>
            <div className="num text-[11px] text-muted-fg">最少 {level.parSteps} 步</div>
          </>
        }
      />

      <main className="mx-auto flex min-h-0 w-full max-w-[420px] flex-1 flex-col items-center justify-center gap-2 py-1">
        <div
          className={['grid w-full gap-1.5', boardWidth, bump ? 'shake' : ''].join(' ')}
          style={{ gridTemplateColumns: `repeat(${level.size}, minmax(0, 1fr))` }}
          role="grid"
          aria-label={`${level.size}×${level.size} 地图`}
        >
          {Array.from({ length: level.size * level.size }, (_, i) => {
            const x = i % level.size;
            const y = Math.floor(i / level.size);
            const wall = isWall(level, x, y);
            const goal = x === level.goal[0] && y === level.goal[1];
            const robotHere = pos.x === x && pos.y === y;
            return (
              <div
                key={i}
                role="gridcell"
                className={['aspect-square', cellClass(x, y, wall, goal)].join(' ')}
                aria-label={
                  wall
                    ? `障碍物，第 ${y + 1} 行第 ${x + 1} 列`
                    : goal
                      ? `家（终点），第 ${y + 1} 行第 ${x + 1} 列`
                      : undefined
                }
              >
                {wall ? (
                  <span aria-hidden="true" className="emoji leading-none">
                    🌳
                  </span>
                ) : null}
                {goal && !robotHere ? (
                  <span aria-hidden="true" className="emoji leading-none">
                    🏠
                  </span>
                ) : null}
                {goal && robotHere ? (
                  <span
                    aria-hidden="true"
                    className="emoji absolute right-0.5 top-0.5 text-[15px] leading-none"
                  >
                    🏠
                  </span>
                ) : null}
                {robotHere ? (
                  <span
                    role="img"
                    aria-label={`机器人，第 ${y + 1} 行第 ${x + 1} 列`}
                    className="emoji pop-in relative z-10 text-[28px] leading-none"
                  >
                    🤖
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* 指令条 */}
        <div className="flex min-h-[38px] w-full items-center justify-center rounded-[14px] border-2 border-line bg-muted/60 px-2 py-1">
          {cmds.length === 0 ? (
            <span className="text-[12px] text-muted-fg">方向指令会排在这里</span>
          ) : (
            <ol aria-label="方向指令" className="flex flex-wrap items-center justify-center gap-1">
              {cmds.map((d, i) => (
                <li
                  key={i}
                  aria-label={`第 ${i + 1} 步：${DIR_LABEL[d]}`}
                  className={[
                    'num flex h-7 w-7 items-center justify-center rounded-[9px] border-2 text-sm font-semibold leading-none',
                    badAt === i
                      ? 'border-danger bg-danger/10 text-danger'
                      : cursor === i
                        ? 'border-primary bg-primary text-primary-ink'
                        : 'border-line bg-card text-fg',
                  ].join(' ')}
                >
                  {DIR_ARROW[d]}
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* 方向按钮 */}
        <div className="grid w-full max-w-[310px] grid-cols-4 gap-1.5">
          {DIRS.map((d) => (
            <button
              key={d}
              type="button"
              aria-label={`加一步：${DIR_LABEL[d]}`}
              disabled={running || done}
              onClick={() => add(d)}
              className={[
                'pressable flex h-14 flex-col items-center justify-center rounded-[14px] border-2 border-secondary/25 bg-card leading-none',
                'disabled:opacity-45',
              ].join(' ')}
            >
              <span className="text-xl font-semibold text-secondary">{DIR_ARROW[d]}</span>
              <span className="mt-0.5 text-[11px] text-muted-fg">{DIR_LABEL[d]}</span>
            </button>
          ))}
        </div>

        {/* 操作 */}
        <div className="flex w-full max-w-[340px] items-center gap-1.5">
          <Button
            variant="soft"
            size="sm"
            aria-label="退一步（撤回最后一步）"
            disabled={running || done || cmds.length === 0}
            onClick={undo}
          >
            退一步
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={running || done || cmds.length === 0}
            onClick={clearAll}
          >
            清空
          </Button>
          <Button
            size="md"
            className="flex-1"
            disabled={running || done}
            onClick={run}
          >
            {running ? '走一走…' : '出发！'}
          </Button>
        </div>

        <p
          className={[
            'min-h-[2.3em] max-w-[370px] px-1 text-center text-[12.5px] leading-tight',
            msg ? 'font-medium text-fg' : 'text-muted-fg',
          ].join(' ')}
        >
          {msg ?? level.tip}
        </p>
      </main>

      {result && (
        <WinOverlay
          stars={result.stars}
          title="机器人回家啦！"
          stats={
            <>
              用了 <span className="num font-medium text-fg">{result.steps}</span> 步（最少{' '}
              <span className="num">{level.parSteps}</span> 步） · 用时{' '}
              <span className="num font-medium text-fg">{formatTime(Math.round(result.ms / 1000))}</span> ·{' '}
              {result.mistakes === 0 ? '一次都没撞墙' : `撞墙 ${result.mistakes} 次`}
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
