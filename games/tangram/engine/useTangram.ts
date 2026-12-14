import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { maskIoU, rasterize, type MaskBounds } from '@sdk/mask';
import { transformPolygon, type Pose } from '@sdk/geometry2d';
import { pieceById, type PieceId } from './pieces';
import { collectAnchors, rotatePose, flipPose, snapPose, type SnapResult } from './snap';
import { levelBounds, levelPieces, type LevelDef } from './level';

export interface PieceState {
  id: PieceId;
  pose: Pose | null;
}

export interface TangramApi {
  /** 本关发放的积木（简单关卡只发 2–3 块） */
  pieceIds: PieceId[];
  pieces: PieceState[];
  selected: PieceId | null;
  steps: number;
  hints: number;
  solved: boolean;
  seconds: number;
  canUndo: boolean;
  canRedo: boolean;
  bounds: MaskBounds;
  select: (id: PieceId | null) => void;
  /** 从托盘放到画布中心（点击/键盘路径，非拖拽） */
  takeOut: (id: PieceId) => void;
  putBack: (id: PieceId) => void;
  /** 拖拽中实时更新，不记录历史 */
  moveTo: (id: PieceId, pose: Pose) => void;
  /** 落位预览：返回与真实落位完全一致的吸附结果（纯函数，不改状态） */
  preview: (id: PieceId, pose: Pose) => SnapResult;
  /** 提交落位：吸附 + 记录历史 + 步数 + 判定 */
  commit: (id: PieceId, pose?: Pose) => void;
  rotate: (id: PieceId, delta: number) => void;
  /** 直接设置绝对角度：双指旋转实时跟手用，不记历史、不记步、不判题 */
  setRotation: (id: PieceId, rot: number) => void;
  flip: (id: PieceId) => void;
  nudge: (id: PieceId, dx: number, dy: number) => void;
  undo: () => void;
  redo: () => void;
  reset: () => void;
  hint: () => void;
  /** 自检用：直接铺上解法并判定，用于端到端验证通关链路 */
  debugSolve: () => void;
}

const JUDGE_IOU = 0.965;
/** 幼儿关（difficulty 0）放宽判定：小朋友手抖几毫米不该被判不通过 */
const JUDGE_IOU_KID = 0.9;

export function useTangram(level: LevelDef, onSolved: (info: { steps: number; hints: number; seconds: number }) => void): TangramApi {
  const pieceIds = useMemo(() => levelPieces(level), [level]);
  const emptyBoard = useCallback(
    (): PieceState[] => pieceIds.map((id) => ({ id, pose: null })),
    [pieceIds],
  );
  const [pieces, setPieces] = useState<PieceState[]>(emptyBoard);
  const [selected, setSelected] = useState<PieceId | null>(null);
  const [history, setHistory] = useState<PieceState[][]>([]);
  const [future, setFuture] = useState<PieceState[][]>([]);
  const [steps, setSteps] = useState(0);
  const [hints, setHints] = useState(0);
  const [solved, setSolved] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const solvedRef = useRef(false);

  const bounds = useMemo<MaskBounds>(() => {
    const b = levelBounds(level);
    const pad = 0.8;
    return { minX: b.minX - pad, minY: b.minY - pad, maxX: b.maxX + pad, maxY: b.maxY + pad };
  }, [level]);

  const targetMask = useMemo(() => rasterize(level.silhouette, bounds), [level, bounds]);
  const iouThreshold = level.difficulty === 0 ? JUDGE_IOU_KID : JUDGE_IOU;

  useEffect(() => {
    setPieces(emptyBoard());
    setSelected(null);
    setHistory([]);
    setFuture([]);
    setSteps(0);
    setHints(0);
    setSolved(false);
    setSeconds(0);
    solvedRef.current = false;
  }, [level, emptyBoard]);

  useEffect(() => {
    if (solved) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [solved]);

  const judge = useCallback(
    (ps: PieceState[]): boolean => {
      const polyPoses = ps.filter((p): p is PieceState & { pose: Pose } => p.pose !== null);
      if (polyPoses.length < pieceIds.length) return false;
      const polys = polyPoses.map((p) => transformPolygon(pieceById(p.id).poly, p.pose));
      const mask = rasterize(polys, bounds);
      return maskIoU(mask, targetMask) >= iouThreshold;
    },
    [bounds, targetMask, pieceIds, iouThreshold],
  );

  const finish = useCallback(
    (ps: PieceState[]) => {
      if (solvedRef.current) return;
      if (!judge(ps)) return;
      solvedRef.current = true;
      setSolved(true);
      onSolved({ steps: steps + 1, hints, seconds });
    },
    [judge, onSolved, steps, hints, seconds],
  );

  const pushHistory = useCallback((snapshot: PieceState[]) => {
    setHistory((h) => [...h.slice(-49), snapshot]);
    setFuture([]);
  }, []);

  /**
   * 共享吸附逻辑：预览与真实落位必须走同一条路径，才能做到"所见即所得"。
   * anchors 由「其他已放置块的顶点 + 轮廓顶点」构成。
   */
  const computeSnap = useCallback(
    (id: PieceId, pose: Pose): SnapResult => {
      const anchors = collectAnchors(
        pieces
          .filter((p) => p.id !== id && p.pose)
          .map((p) => transformPolygon(pieceById(p.id).poly, p.pose as Pose))
          .concat([level.silhouette.flat()]),
      );
      return snapPose(pieceById(id), pose, anchors);
    },
    [pieces, level.silhouette],
  );

  const preview = useCallback(
    (id: PieceId, pose: Pose) => computeSnap(id, pose),
    [computeSnap],
  );

  const commit = useCallback(
    (id: PieceId, pose?: Pose) => {
      const cur = pieces.find((p) => p.id === id);
      if (!cur) return;
      const base = pose ?? cur.pose;
      if (!base) return;
      const snapped = computeSnap(id, base).pose;
      const next = pieces.map((p) => (p.id === id ? { ...p, pose: snapped } : p));
      pushHistory(pieces);
      setPieces(next);
      setSteps((s) => s + 1);
      queueMicrotask(() => finish(next));
    },
    [finish, computeSnap, pieces, pushHistory],
  );

  const moveTo = useCallback((id: PieceId, pose: Pose) => {
    setPieces((prev) => prev.map((p) => (p.id === id ? { ...p, pose } : p)));
  }, []);

  const takeOut = useCallback(
    (id: PieceId) => {
      const center: Pose = {
        x: (bounds.minX + bounds.maxX) / 2,
        y: (bounds.minY + bounds.maxY) / 2,
        rot: 0,
      };
      setPieces((prev) => prev.map((p) => (p.id === id ? { ...p, pose: center } : p)));
      setSelected(id);
      setSteps((s) => s + 1);
    },
    [bounds],
  );

  const putBack = useCallback(
    (id: PieceId) => {
      pushHistory(pieces);
      setPieces((prev) => prev.map((p) => (p.id === id ? { ...p, pose: null } : p)));
      setSelected(null);
    },
    [pieces, pushHistory],
  );

  const rotate = useCallback(
    (id: PieceId, delta: number) => {
      setPieces((prev) =>
        prev.map((p) => (p.id === id && p.pose ? { ...p, pose: rotatePose(id, p.pose, delta) } : p)),
      );
    },
    [],
  );

  const setRotation = useCallback((id: PieceId, rot: number) => {
    setPieces((prev) =>
      prev.map((p) =>
        p.id === id && p.pose ? { ...p, pose: { ...p.pose, rot: ((rot % 360) + 360) % 360 } } : p,
      ),
    );
  }, []);

  const flip = useCallback((id: PieceId) => {
    setPieces((prev) => prev.map((p) => (p.id === id && p.pose ? { ...p, pose: flipPose(id, p.pose) } : p)));
  }, []);

  const nudge = useCallback((id: PieceId, dx: number, dy: number) => {
    setPieces((prev) =>
      prev.map((p) => (p.id === id && p.pose ? { ...p, pose: { ...p.pose, x: p.pose.x + dx, y: p.pose.y + dy } } : p)),
    );
  }, []);

  const undo = useCallback(() => {
    if (!history.length) return;
    const snapshot = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [...f, pieces]);
    setPieces(snapshot);
    setSteps((s) => Math.max(0, s - 1));
  }, [history, pieces]);

  const redo = useCallback(() => {
    if (!future.length) return;
    const snapshot = future[future.length - 1];
    setFuture((f) => f.slice(0, -1));
    setHistory((h) => [...h, pieces]);
    setPieces(snapshot);
    setSteps((s) => s + 1);
  }, [future, pieces]);

  const reset = useCallback(() => {
    pushHistory(pieces);
    setPieces(emptyBoard());
    setSelected(null);
    setSteps(0);
    setHints(0);
    setSolved(false);
    solvedRef.current = false;
    setSeconds(0);
  }, [pieces, pushHistory, emptyBoard]);

  const hint = useCallback(() => {
    const sol = level.solutions[0];
    if (!sol) return;
    const target = sol.find((s) => {
      const cur = pieces.find((p) => p.id === s.piece);
      if (!cur || !cur.pose) return true;
      const dx = cur.pose.x - s.x;
      const dy = cur.pose.y - s.y;
      return Math.hypot(dx, dy) > 0.4 || Math.abs(((cur.pose.rot - s.rot) % 360 + 360) % 360) > 8;
    });
    if (!target) return;
    pushHistory(pieces);
    const next = pieces.map((p) =>
      p.id === target.piece ? { ...p, pose: { x: target.x, y: target.y, rot: target.rot, flip: target.flip } } : p,
    );
    setPieces(next);
    setHints((h) => h + 1);
    setSelected(target.piece);
    // 提示放到最后一块时也要判定通关（简单关卡只有 2–3 块，很容易被提示铺满）
    queueMicrotask(() => finish(next));
  }, [level.solutions, pieces, pushHistory, finish]);

  const debugSolve = useCallback(() => {
    const sol = level.solutions[0];
    if (!sol) return;
    const ps = pieceIds.map((id) => {
      const s = sol.find((x) => x.piece === id);
      return { id, pose: s ? { x: s.x, y: s.y, rot: s.rot, flip: s.flip } : null };
    });
    setPieces(ps);
    setSteps(ps.length);
    queueMicrotask(() => finish(ps));
  }, [level.solutions, finish, pieceIds]);

  return {
    debugSolve,
    pieceIds,
    pieces,
    selected,
    steps,
    hints,
    solved,
    seconds,
    canUndo: history.length > 0,
    canRedo: future.length > 0,
    bounds,
    select: setSelected,
    takeOut,
    putBack,
    moveTo,
    preview,
    commit,
    rotate,
    setRotation,
    flip,
    nudge,
    undo,
    redo,
    reset,
    hint,
  };
}
