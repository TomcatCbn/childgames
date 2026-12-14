/** 难度档位文案：大厅/关卡页/游戏内共用一套说法 */
export const DIFF_LABEL = ['幼儿', '入门', '轻松', '进阶', '挑战', '大师'];

export function diffLabel(d: number): string {
  return DIFF_LABEL[d] ?? DIFF_LABEL[DIFF_LABEL.length - 1];
}
