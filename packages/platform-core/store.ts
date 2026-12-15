import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { PlayerSettings } from '@sdk/types';
import { setSoundEnabled } from './audio';

export interface ProgressEntry {
  stars: number;
  bestMs: number;
  bestSteps: number;
  clearedAt: number;
}

type ProgressMap = Record<string, Record<string, ProgressEntry>>;

/** 「我的游戏」里一款游戏的状态：想玩 / 不想玩 / 已归档；不在表里 = 未标记 */
export type ShelfStatus = 'want' | 'skip' | 'archive';
type LibraryMap = Record<string, ShelfStatus>;

const DEFAULT_SETTINGS: PlayerSettings = {
  sound: true,
  reduceMotion: false,
  theme: 'light',
  lang: 'zh',
};

interface ArcadeState {
  settings: PlayerSettings;
  profileId: string;
  nickname: string;
  progress: ProgressMap;
  /** 游戏书架：哪些想玩、哪些不想玩、哪些通关后归档了。本机保存，随 arcade.v1 持久化 */
  library: LibraryMap;
  setSettings: (patch: Partial<PlayerSettings>) => void;
  setNickname: (name: string) => void;
  /** 设置书架状态；传 null 表示取消标记（回到未分类） */
  setShelf: (gameId: string, shelf: ShelfStatus | null) => void;
  complete: (gameId: string, p: { levelId: string; stars: number; ms: number; steps: number }) => void;
  resetProgress: (gameId: string) => void;
  mergeRemote: (remote: ProgressMap) => void;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `p-${Math.random().toString(36).slice(2, 10)}`;
}

const apiBase = '/api';

export const useArcade = create<ArcadeState>()(
  persist(
    (set, get) => ({
      settings: DEFAULT_SETTINGS,
      profileId: newId(),
      nickname: '',
      progress: {},

      library: {},

      setSettings: (patch) => {
        const next = { ...get().settings, ...patch };
        setSoundEnabled(next.sound);
        set({ settings: next });
        void pushSettings(next);
      },

      setNickname: (name) => {
        set({ nickname: name });
        void pushProfile(get().profileId, name);
      },

      setShelf: (gameId, shelf) => {
        const next = { ...get().library };
        if (shelf) next[gameId] = shelf;
        else delete next[gameId];
        set({ library: next });
      },

      complete: (gameId, p) => {
        const all = get().progress;
        const game = { ...(all[gameId] ?? {}) };
        const prev = game[p.levelId];
        const better =
          !prev ||
          p.stars > prev.stars ||
          (p.stars === prev.stars && p.ms > 0 && (prev.bestMs === 0 || p.ms < prev.bestMs));
        if (better) {
          game[p.levelId] = {
            stars: Math.max(p.stars, prev?.stars ?? 0),
            bestMs: prev && prev.bestMs > 0 ? Math.min(prev.bestMs, p.ms || prev.bestMs) : p.ms,
            bestSteps: prev && prev.bestSteps > 0 ? Math.min(prev.bestSteps, p.steps || prev.bestSteps) : p.steps,
            clearedAt: Date.now(),
          };
        }
        set({ progress: { ...all, [gameId]: game } });
        void pushProgress(get().profileId, gameId, game[p.levelId]);
      },

      resetProgress: (gameId) => {
        const all = { ...get().progress };
        delete all[gameId];
        set({ progress: all });
        void fetch(`${apiBase}/progress/${get().profileId}/${gameId}`, { method: 'DELETE' }).catch(
          () => {},
        );
      },

      mergeRemote: (remote) => {
        const all = { ...get().progress };
        for (const [gameId, levels] of Object.entries(remote)) {
          const mine = { ...(all[gameId] ?? {}) };
          for (const [levelId, r] of Object.entries(levels)) {
            const local = mine[levelId];
            if (!local || r.stars > local.stars) mine[levelId] = r;
            else if (r.stars === local.stars && r.bestMs > 0 && (local.bestMs === 0 || r.bestMs < local.bestMs))
              mine[levelId] = { ...local, bestMs: r.bestMs };
          }
          all[gameId] = mine;
        }
        set({ progress: all });
      },
    }),
    {
      name: 'arcade.v1',
      partialize: (s) => ({
        settings: s.settings,
        profileId: s.profileId,
        nickname: s.nickname,
        progress: s.progress,
        library: s.library,
      }),
      onRehydrateStorage: () => (state) => {
        if (state) setSoundEnabled(state.settings.sound);
      },
    },
  ),
);

async function pushProgress(profileId: string, gameId: string, entry: ProgressEntry) {
  try {
    await fetch(`${apiBase}/progress/${profileId}/${gameId}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(entry),
      keepalive: true,
    });
  } catch {
    /* 局域网服务不可用时静默降级为本地存档 */
  }
}

async function pushProfile(profileId: string, nickname: string) {
  try {
    await fetch(`${apiBase}/profiles`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: profileId, nickname }),
    });
  } catch {
    /* ignore */
  }
}

let settingsTimer: ReturnType<typeof setTimeout> | null = null;
async function pushSettings(s: PlayerSettings) {
  if (settingsTimer) clearTimeout(settingsTimer);
  settingsTimer = setTimeout(() => {
    fetch(`${apiBase}/settings`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ profileId: useArcade.getState().profileId, settings: s }),
    }).catch(() => {});
  }, 600);
}

export async function pullRemote(profileId: string): Promise<void> {
  try {
    const res = await fetch(`${apiBase}/progress/${profileId}`);
    if (!res.ok) return;
    const data = (await res.json()) as ProgressMap;
    useArcade.getState().mergeRemote(data);
  } catch {
    /* offline ok */
  }
}

export function totalStars(progress: ProgressMap, gameId: string): number {
  const g = progress[gameId];
  if (!g) return 0;
  return Object.values(g).reduce((s, v) => s + v.stars, 0);
}
