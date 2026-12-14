/**
 * 可复现的伪随机工具：同一个字符串种子永远得到同一套题。
 * 关卡里的随机排布都用它，刷新页面不会「换题」，方便小朋友反复玩同一关。
 */

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32：小巧、够用的 32 位种子随机数发生器 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates 洗牌，不修改原数组 */
export function shuffle<T>(list: readonly T[], rng: () => number): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 从列表里随机取 n 个（不放回） */
export function sample<T>(list: readonly T[], n: number, rng: () => number): T[] {
  return shuffle(list, rng).slice(0, Math.max(0, Math.min(n, list.length)));
}
