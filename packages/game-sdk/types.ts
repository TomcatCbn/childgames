import type { ComponentType } from 'react';

export interface Localized {
  zh: string;
  en: string;
}

export type GameKind = 'single' | 'local-multi' | 'online';

/** 平台与游戏之间的唯一契约。新增游戏只需提供一个 manifest。 */
export interface GameManifest {
  /** 全局唯一，用于路由与存档键，如 'tangram' */
  id: string;
  slug: string;
  title: Localized;
  description: Localized;
  /** 卡片强调色，取设计系统的 --color-primary/secondary/accent 之一 */
  accent: 'primary' | 'secondary' | 'accent';
  /** 大厅里的排列顺序（可选，小的在前）；缺省排在最后，同序按 id */
  order?: number;
  tags: Localized[];
  kind: GameKind;
  /** 是否由平台渲染关卡选择页（需要提供 useLevels） */
  hasLevels: boolean;
  /** 大厅卡片缩略图。游戏自带，平台只负责摆放，不 import 游戏实现 */
  Preview?: ComponentType<{ className?: string }>;
  /** 关卡清单钩子：平台关卡选择页通过它取数据，避免平台认识具体游戏 */
  useLevels?: () => { levels: LevelMeta[]; loading: boolean };
  /** 游戏本体，懒加载 */
  Component: ComponentType<GameProps>;
}

export interface PlayerSettings {
  sound: boolean;
  reduceMotion: boolean;
  theme: 'light' | 'dark';
  lang: 'zh' | 'en';
}

export interface LevelProgress {
  stars: number;
  bestMs: number;
  bestSteps: number;
  clearedAt: number;
}

export interface GameProgress {
  levelId: string;
  stars: number;
  ms: number;
  steps: number;
}

export interface GameProps {
  levelId: string;
  levelIndex: number;
  settings: PlayerSettings;
  onComplete: (p: GameProgress) => void;
  onExit: () => void;
  onNext: () => void;
  hasNext: boolean;
}

export interface LevelMeta {
  id: string;
  name: string;
  difficulty: number;
  /** 本关发放的积木（缺省 = 全部），列表页用来标注「X 块」 */
  pieces?: string[];
  /** 一句话说明这一关要拼什么（小朋友关卡用来给家长提示） */
  tip?: string;
  /** 卡片上那行小字，缺省时平台按「N 块」拼（七巧板用），数独这类游戏自己给 */
  detail?: string;
  parSteps?: number;
  parTimeSec?: number;
}

export interface LevelPack {
  gameId: string;
  levels: LevelMeta[];
}
