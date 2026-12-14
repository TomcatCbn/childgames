import type { ReactNode } from 'react';

/**
 * 「听做相反」的 10 个动作图卡。
 * 全部用简单线条小人 + 箭头画出来：不认字也能看懂，比 emoji 更稳定（不同手机 emoji 长得不一样）。
 * 配色写死具体色值（不引用 CSS 变量，避免部分内核解析 SVG 属性里的 var() 失败变黑）。
 */
export type ActionId =
  | 'stand'
  | 'squat'
  | 'handsUp'
  | 'handsDown'
  | 'eyesOpen'
  | 'eyesClosed'
  | 'turnLeft'
  | 'turnRight'
  | 'nod'
  | 'shake';

export const ACTION_LABEL: Record<ActionId, string> = {
  stand: '起立',
  squat: '蹲下',
  handsUp: '举起手',
  handsDown: '放下手',
  eyesOpen: '睁眼',
  eyesClosed: '闭眼',
  turnLeft: '向左转',
  turnRight: '向右转',
  nod: '点点头',
  shake: '摇摇头',
};

export const OPPOSITE: Record<ActionId, ActionId> = {
  stand: 'squat',
  squat: 'stand',
  handsUp: 'handsDown',
  handsDown: 'handsUp',
  eyesOpen: 'eyesClosed',
  eyesClosed: 'eyesOpen',
  turnLeft: 'turnRight',
  turnRight: 'turnLeft',
  nod: 'shake',
  shake: 'nod',
};

export const ACTION_IDS: ActionId[] = [
  'stand',
  'squat',
  'handsUp',
  'handsDown',
  'eyesOpen',
  'eyesClosed',
  'turnLeft',
  'turnRight',
  'nod',
  'shake',
];

const BODY = '#7c3aed';
const HEAD = '#8b5cf6';
const ARROW = '#f59e0b';

const ACTION_NODE: Record<ActionId, ReactNode> = {
  stand: (
    <>
      <circle cx="56" cy="26" r="10" fill={HEAD} />
      <path d="M56 38 V64" stroke={BODY} strokeWidth="8" strokeLinecap="round" />
      <path
        d="M56 44 L44 60 M56 44 L68 60"
        fill="none"
        stroke={BODY}
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M56 64 L48 84 M56 64 L64 84" stroke={BODY} strokeWidth="8" strokeLinecap="round" />
      <path
        d="M20 56 V28 M12 36 L20 26 L28 36"
        fill="none"
        stroke={ARROW}
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  squat: (
    <>
      <circle cx="48" cy="36" r="10" fill={HEAD} />
      <path d="M49 46 L46 60" stroke={BODY} strokeWidth="8" strokeLinecap="round" />
      <path
        d="M46 60 L31 70 L34 82 M46 60 L63 68 L60 82"
        fill="none"
        stroke={BODY}
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M49 50 L67 55" stroke={BODY} strokeWidth="7" strokeLinecap="round" />
      <path
        d="M18 26 V56 M10 46 L18 58 L26 46"
        fill="none"
        stroke={ARROW}
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  handsUp: (
    <>
      <circle cx="50" cy="38" r="11" fill={HEAD} />
      <path d="M50 50 V82" stroke={BODY} strokeWidth="9" strokeLinecap="round" />
      <path
        d="M50 58 L26 30 M50 58 L74 30"
        fill="none"
        stroke={BODY}
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="26" cy="30" r="5.5" fill={BODY} />
      <circle cx="74" cy="30" r="5.5" fill={BODY} />
    </>
  ),
  handsDown: (
    <>
      <circle cx="50" cy="36" r="11" fill={HEAD} />
      <path d="M50 48 V80" stroke={BODY} strokeWidth="9" strokeLinecap="round" />
      <path
        d="M50 56 L32 84 M50 56 L68 84"
        fill="none"
        stroke={BODY}
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="84" r="5" fill={BODY} />
      <circle cx="68" cy="84" r="5" fill={BODY} />
      <path
        d="M18 22 V44 M11 36 L18 46 L25 36"
        fill="none"
        stroke={ARROW}
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M82 22 V44 M75 36 L82 46 L89 36"
        fill="none"
        stroke={ARROW}
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  eyesOpen: (
    <>
      <path
        d="M12 52 Q50 22 88 52 Q50 82 12 52 Z"
        fill="#ffffff"
        stroke={BODY}
        strokeWidth="7"
        strokeLinejoin="round"
      />
      <circle cx="50" cy="52" r="12" fill={BODY} />
      <circle cx="45" cy="47" r="4.5" fill="#ffffff" />
    </>
  ),
  eyesClosed: (
    <>
      <path d="M14 48 Q50 78 86 48" fill="none" stroke={BODY} strokeWidth="8" strokeLinecap="round" />
      <path
        d="M24 60 L17 72 M50 68 V82 M76 60 L83 72"
        stroke={BODY}
        strokeWidth="7"
        strokeLinecap="round"
      />
    </>
  ),
  turnLeft: (
    <>
      <path
        d="M72 82 V56 A24 24 0 0 0 24 56"
        fill="none"
        stroke={BODY}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path d="M9 56 L26 43 L26 69 Z" fill={BODY} />
    </>
  ),
  turnRight: (
    <>
      <path
        d="M28 82 V56 A24 24 0 0 1 76 56"
        fill="none"
        stroke={BODY}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path d="M91 56 L74 43 L74 69 Z" fill={BODY} />
    </>
  ),
  nod: (
    <>
      <circle cx="42" cy="46" r="22" fill="#ffffff" stroke={BODY} strokeWidth="7" />
      <circle cx="34" cy="42" r="3.2" fill={BODY} />
      <circle cx="50" cy="42" r="3.2" fill={BODY} />
      <path d="M33 54 Q42 63 51 54" fill="none" stroke={BODY} strokeWidth="5" strokeLinecap="round" />
      <path
        d="M82 28 V66 M71 38 L82 26 L93 38 M71 56 L82 68 L93 56"
        fill="none"
        stroke={ARROW}
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  shake: (
    <>
      <circle cx="50" cy="40" r="21" fill="#ffffff" stroke={BODY} strokeWidth="7" />
      <circle cx="42" cy="36" r="3.2" fill={BODY} />
      <circle cx="58" cy="36" r="3.2" fill={BODY} />
      <path d="M41 47 Q50 55 59 47" fill="none" stroke={BODY} strokeWidth="5" strokeLinecap="round" />
      <path
        d="M26 80 H74 M35 71 L24 80 L35 89 M65 71 L76 80 L65 89"
        fill="none"
        stroke={ARROW}
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
};

/** 100×100 坐标系里的图卡本体（含淡紫圆角底），可放进 <g transform> 复用（大厅缩略图） */
export function ActionArt({ id }: { id: ActionId }) {
  return (
    <>
      <rect x="3" y="3" width="94" height="94" rx="24" fill="#f5f3ff" />
      {ACTION_NODE[id]}
    </>
  );
}

export function ActionIcon({ id, className }: { id: ActionId; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      <ActionArt id={id} />
    </svg>
  );
}
