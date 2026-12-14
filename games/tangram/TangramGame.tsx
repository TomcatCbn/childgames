import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '@sdk/types';
import type { Pose } from '@sdk/geometry2d';
import { Button } from '@ui/Button';
import { IconBack, IconFlip, IconRotate } from '@ui/icons';
import { haptic, sfx } from '@platform/audio';
import { useArcade } from '@platform/store';
import { Board } from './Board';
import { Tray } from './Tray';
import { Toolbar } from './Toolbar';
import { ResultOverlay } from './ResultOverlay';
import { pieceById, type PieceId } from './engine/pieces';
import { computeStars, loadLevels, type LevelDef } from './engine/level';
import { useTangram } from './engine/useTangram';
import { angleDelta } from './engine/snap';

interface DragState {
  id: PieceId;
  rot: number;
  flip: boolean;
  from: 'tray' | 'board';
  /** 抓取点相对块质心的世界坐标偏移：按住块的边角拖动时，块不会跳到手指正下方 */
  grab: [number, number];
  pointer: { x: number; y: number };
  /** 拖动中这块积木的实时位姿。它只是「显示位姿」，不写进棋局状态，
      所以撤销能干净地回到拖动前；松手 commit 才真正落位。 */
  pose: Pose;
  moved: boolean;
}

export function TangramGame(props: GameProps) {
  const { levelId, levelIndex, onComplete, onExit, onNext, hasNext, settings } = props;
  const [levels, setLevels] = useState<LevelDef[] | null>(null);
  const reduceMotion = useArcade((s) => s.settings.reduceMotion);

  useEffect(() => {
    let alive = true;
    loadLevels('tangram').then((list) => {
      if (alive) setLevels(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  const level = useMemo(() => {
    if (!levels?.length) return null;
    return levels.find((l) => l.id === levelId) ?? levels[levelIndex] ?? levels[0];
  }, [levels, levelId, levelIndex]);

  if (!level) {
    return (
      <div className="flex h-full items-center justify-center text-muted-fg">
        {levels ? '关卡数据为空，请先运行 npm run gen:levels' : '加载关卡…'}
      </div>
    );
  }

  return <TangramStage key={level.id} level={level} levels={levels!} onComplete={onComplete} onExit={onExit} onNext={onNext} hasNext={hasNext} reduceMotion={reduceMotion} />;
}

function TangramStage({
  level,
  levels,
  onComplete,
  onExit,
  onNext,
  hasNext,
  reduceMotion,
}: {
  level: LevelDef;
  levels: LevelDef[];
  onComplete: GameProps['onComplete'];
  onExit: GameProps['onExit'];
  onNext: GameProps['onNext'];
  hasNext: boolean;
  reduceMotion: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [previewPose, setPreviewPose] = useState<{ id: PieceId; pose: Pose } | null>(null);
  const [result, setResult] = useState<{ stars: number; seconds: number; steps: number; hints: number } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const rafRef = useRef(0);
  const snappedRef = useRef(false);
  /** 上一次「单击未拖动」的画板块，用于识别双击 */
  const lastTapRef = useRef<{ id: PieceId; t: number } | null>(null);
  /** 当前按下的指针，双指旋转用 */
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ id: PieceId; startAngle: number; startRot: number } | null>(null);

  const handleSolved = useCallback(
    (info: { steps: number; hints: number; seconds: number }) => {
      const stars = computeStars({
        hints: info.hints,
        steps: info.steps,
        seconds: info.seconds,
        parSteps: level.parSteps,
        parTimeSec: level.parTimeSec,
      });
      setResult({ stars, seconds: info.seconds, steps: info.steps, hints: info.hints });
      sfx.win();
      onComplete({ levelId: level.id, stars, ms: info.seconds * 1000, steps: info.steps });
    },
    [level, onComplete],
  );

  const api = useTangram(level, handleSolved);
  const apiRef = useRef(api);
  apiRef.current = api;

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('autosolve')) return;
    const t = window.setTimeout(() => apiRef.current.debugSolve(), 500);
    return () => window.clearTimeout(t);
  }, []);

  /** 屏幕 → 画布世界坐标（走 CTM 逆变换，兼容 preserveAspectRatio 的留白） */
  const screenToWorld = useCallback((clientX: number, clientY: number): [number, number] => {
    const svg = svgRef.current;
    if (!svg) return [0, 0];
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const m = svg.getScreenCTM();
    if (!m) return [0, 0];
    const p = pt.matrixTransform(m.inverse());
    return [p.x, p.y];
  }, []);

  /** 画布上 1 世界单位对应多少屏幕像素（从 CTM 取，含 viewBox 缩放） */
  const worldScale = useCallback((): number => {
    const m = svgRef.current?.getScreenCTM();
    return m ? Math.hypot(m.a, m.b) : 40;
  }, []);

  const isInsideBoard = useCallback((x: number, y: number): boolean => {
    const wrap = wrapRef.current?.getBoundingClientRect();
    return Boolean(wrap && x >= wrap.left && x <= wrap.right && y >= wrap.top && y <= wrap.bottom);
  }, []);

  const startDrag = useCallback(
    (id: PieceId, pose: Pose | null, clientX: number, clientY: number, initialRot = 0) => {
      // 双指旋转进行中：第二根手指的 pointerdown 会走到这里，不能重启单指拖拽
      if (pinchRef.current) return;
      // 双击画板上的块 = 顺时针转 45°（与工具栏按钮同一效果）
      if (pose) {
        const lt = lastTapRef.current;
        if (lt && lt.id === id && Date.now() - lt.t < 300) {
          lastTapRef.current = null;
          api.rotate(id, 45);
          sfx.rotate();
          return;
        }
      }

      const [wx, wy] = screenToWorld(clientX, clientY);
      // 抓取点偏移只对画布上已有的块有意义；从托盘拿出时块质心就落在手指下
      const grab: [number, number] = pose ? [wx - pose.x, wy - pose.y] : [0, 0];

      const next: DragState = {
        id,
        rot: pose?.rot ?? initialRot,
        flip: pose?.flip ?? false,
        from: pose ? 'board' : 'tray',
        grab,
        pointer: { x: clientX, y: clientY },
        pose: pose ?? { x: wx, y: wy, rot: initialRot, flip: false },
        moved: false,
      };
      dragRef.current = next;
      setDrag(next);
      setPreviewPose(null);
      api.select(id);
      sfx.pick();
    },
    [api, screenToWorld],
  );

  useEffect(() => {
    if (!drag) return;

    const onMove = (e: PointerEvent) => {
      const cur = dragRef.current;
      if (!cur) return;
      const moved =
        cur.moved || Math.abs(e.clientX - cur.pointer.x) > 4 || Math.abs(e.clientY - cur.pointer.y) > 4;
      if (!moved) {
        dragRef.current = { ...cur, pointer: { x: e.clientX, y: e.clientY } };
        return;
      }

      const [wx, wy] = screenToWorld(e.clientX, e.clientY);
      // 积木本体直接跟手：没有浮层、没有透明度、没有滤镜，就是画布上这块 SVG
      const next = {
        ...cur,
        pointer: { x: e.clientX, y: e.clientY },
        pose: { ...cur.pose, x: wx - cur.grab[0], y: wy - cur.grab[1] },
        moved,
      };
      dragRef.current = next;
      setDrag(next);

      // 落位预览：rAF 节流，每帧最多算一次吸附
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const c = dragRef.current;
        if (!c?.moved) return;
        if (!isInsideBoard(c.pointer.x, c.pointer.y)) {
          setPreviewPose(null);
          snappedRef.current = false;
          return;
        }
        const res = apiRef.current.preview(c.id, c.pose);
        setPreviewPose({ id: c.id, pose: res.pose });
        // 只在「未吸附 → 吸附」的边沿轻震一次，避免持续震动
        if (res.snapped && !snappedRef.current) haptic(12);
        snappedRef.current = res.snapped;
      });
    };

    const onUp = (e: PointerEvent) => {
      const cur = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      setPreviewPose(null);
      snappedRef.current = false;
      cancelAnimationFrame(rafRef.current);
      if (!cur) return;
      const a = apiRef.current;

      if (!cur.moved) {
        if (cur.from === 'tray') a.takeOut(cur.id);
        else {
          a.select(cur.id);
          lastTapRef.current = { id: cur.id, t: Date.now() };
        }
        return;
      }

      if (isInsideBoard(e.clientX, e.clientY)) {
        const [wx, wy] = screenToWorld(e.clientX, e.clientY);
        a.commit(cur.id, {
          x: wx - cur.grab[0],
          y: wy - cur.grab[1],
          rot: cur.rot,
          flip: cur.flip,
        });
        haptic(18);
        sfx.snap();
      } else if (cur.from === 'board') {
        a.putBack(cur.id);
      } else {
        // 从托盘拖出又扔到画布外：这块从没真正落到棋局里，直接取消选择即可
        a.select(null);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [drag !== null, isInsideBoard, screenToWorld]);

  /** 兜底：真机上 pointerup 可能丢失（手指滑出窗口、系统手势、通知栏下拉），
      那样跟随块会一直挂在屏幕上。失焦/切后台时强制清掉拖拽状态。 */
  useEffect(() => {
    const reset = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      setDrag(null);
      setPreviewPose(null);
      snappedRef.current = false;
      cancelAnimationFrame(rafRef.current);
    };
    const onHide = () => {
      if (document.hidden) reset();
    };
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);

  /** 双指旋转：两指捏住块转动，实时跟手（不量化），松手落位吸附到 45° */
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointersRef.current.size !== 2) return;
      const a = apiRef.current;
      const target = dragRef.current?.id ?? a.selected;
      if (!target) return;
      const st = a.pieces.find((p) => p.id === target);
      if (!st?.pose) return;
      const pts = [...pointersRef.current.values()];
      // 两指中点要落在块附近：避免在画布空白处双指误把已选中的块转走
      const [mx, my] = screenToWorld((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
      if (Math.hypot(mx - st.pose.x, my - st.pose.y) > pieceById(target).radius * 2.2) return;

      pinchRef.current = {
        id: target,
        startAngle: Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x),
        startRot: st.pose.rot,
      };
      // 双指接管，取消单指拖拽的幽灵块
      dragRef.current = null;
      setDrag(null);
      setPreviewPose(null);
    };

    const onMove = (e: PointerEvent) => {
      if (!pointersRef.current.has(e.pointerId)) return;
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pin = pinchRef.current;
      if (!pin || pointersRef.current.size < 2) return;
      const pts = [...pointersRef.current.values()];
      const ang = Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x);
      // 屏幕坐标 y 向下、SVG rotate 正角也顺时针，方向天然一致
      apiRef.current.setRotation(pin.id, pin.startRot + angleDelta(pin.startAngle, ang));
    };

    const onUp = (e: PointerEvent) => {
      pointersRef.current.delete(e.pointerId);
      const pin = pinchRef.current;
      if (!pin || pointersRef.current.size >= 2) return;
      pinchRef.current = null;
      const a = apiRef.current;
      const st = a.pieces.find((p) => p.id === pin.id);
      if (!st?.pose) return;
      const diff = Math.abs((((st.pose.rot - pin.startRot) % 360) + 360) % 360);
      if (diff > 2 && diff < 358) {
        a.commit(pin.id, st.pose); // commit 内部按 45° 量化并吸附
        sfx.snap();
      } else {
        a.setRotation(pin.id, pin.startRot); // 没真的转动，回滚
      }
    };

    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
    };
  }, [screenToWorld]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const api = apiRef.current;

      // 1-7：把对应积木放进/收回画布（简单关卡只有 2–3 块，按实际发放数生效）。
      // 之所以用数字键而不是 Tab 聚焦：SVG <g> 一旦可聚焦，按住拖动时
      // Chromium 会画出一个巨大黑圆盖住它（详见 PieceShape 的注释）。
      const n = Number(e.key);
      if (n >= 1 && n <= api.pieceIds.length) {
        const id = api.pieceIds[n - 1];
        const onBoard = Boolean(api.pieces.find((p) => p.id === id)?.pose);
        if (onBoard) api.putBack(id);
        else api.takeOut(id);
        e.preventDefault();
        return;
      }

      const sel = api.selected;
      if (!sel) return;
      const step = e.shiftKey ? 0.1 : 0.25;
      switch (e.key) {
        case 'ArrowLeft':
          api.nudge(sel, -step, 0);
          e.preventDefault();
          break;
        case 'ArrowRight':
          api.nudge(sel, step, 0);
          e.preventDefault();
          break;
        case 'ArrowUp':
          api.nudge(sel, 0, -step);
          e.preventDefault();
          break;
        case 'ArrowDown':
          api.nudge(sel, 0, step);
          e.preventDefault();
          break;
        case 'q':
        case 'Q':
          api.rotate(sel, 45);
          sfx.rotate();
          e.preventDefault();
          break;
        case 'e':
        case 'E':
          api.rotate(sel, -45);
          sfx.rotate();
          e.preventDefault();
          break;
        case 'f':
        case 'F':
          api.flip(sel);
          sfx.rotate();
          e.preventDefault();
          break;
        case 'Enter': {
          const st = api.pieces.find((p) => p.id === sel);
          if (st?.pose) api.commit(sel, st.pose);
          e.preventDefault();
          break;
        }
        case 'Escape':
          api.select(null);
          break;
        case 'Backspace':
        case 'Delete':
          api.putBack(sel);
          e.preventDefault();
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const diffLabel = ['幼儿', '入门', '轻松', '进阶', '挑战', '大师'][level.difficulty] ?? '进阶';

  return (
    <div className={`flex h-full flex-col gap-2 md:flex-row md:items-stretch ${reduceMotion ? 'no-motion' : ''}`}>
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={onExit} icon={<IconBack size={18} />} aria-label="返回关卡列表">
            关卡
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-semibold">{level.name}</h1>
              <span className="shrink-0 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                {diffLabel}
              </span>
            </div>
            <p className="text-[11px] text-muted-fg num">
              第 {levels.findIndex((l) => l.id === level.id) + 1} / {levels.length} 关 · 用 {api.pieceIds.length} 块
              {level.tip ? ` · ${level.tip}` : ''}
            </p>
          </div>
        </div>

        <div ref={wrapRef} className="relative min-h-0 flex-1">
          <Board
            ref={svgRef}
            level={level}
            api={api}
            dragPose={drag ? { id: drag.id, pose: drag.pose } : null}
            previewPose={previewPose}
            onPiecePointerDown={(id, pose, cx, cy) => startDrag(id as PieceId, pose, cx, cy)}
          />

          {api.selected && !drag && (
            <div className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-2">
              <div className="pointer-events-auto flex gap-1 rounded-full bg-card/95 p-1 shadow-md">
                <button
                  type="button"
                  className="flex h-9 items-center gap-1 rounded-full px-3 text-xs font-medium text-fg"
                  onClick={() => api.rotate(api.selected as PieceId, 45)}
                  aria-label="顺时针旋转 45 度"
                >
                  <IconRotate size={16} />
                  <span>45°</span>
                </button>
                <button
                  type="button"
                  className="flex h-9 items-center gap-1 rounded-full px-3 text-xs font-medium text-fg"
                  onClick={() => api.flip(api.selected as PieceId)}
                  aria-label="翻转"
                  disabled={api.selected !== 'para'}
                  style={{ opacity: api.selected === 'para' ? 1 : 0.35 }}
                >
                  <IconFlip size={16} />
                </button>
              </div>
            </div>
          )}

          {result && (
            <ResultOverlay
              stars={result.stars}
              seconds={result.seconds}
              steps={result.steps}
              hints={result.hints}
              hasNext={hasNext}
              onNext={onNext}
              onReplay={() => {
                setResult(null);
                api.reset();
              }}
              onExit={onExit}
            />
          )}
        </div>

        <Toolbar api={api} onReset={() => api.reset()} />
      </div>

      {/* 必须给托盘一个「确定高度」：手机是 38vh，宽屏下取整列高度。
          若在 md 下写成 h-auto，内部 h-full 会失去百分比参照，格子可能塌成 0 高。 */}
      <div className="h-[38vh] shrink-0 md:h-full md:w-80 lg:w-96">
        <Tray
          api={api}
          getUnitPx={worldScale}
          draggingId={drag?.id ?? null}
          onDragStart={(id, cx, cy, rot) => startDrag(id as PieceId, null, cx, cy, rot)}
        />
      </div>
    </div>
  );
}
