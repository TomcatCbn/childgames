/**
 * 轻量版本守卫：解决「手机浏览器缓存了旧 index.html，改版后仍加载含 bug 的旧 JS/CSS」。
 * 原理：当前页面 index.html 引用的主 JS 带构建 hash（如 index-CTS9SFjD.js），
 * 每次构建必变。启动后向 /api/version 询问服务端最新 hash，不一致则说明
 * 页面是缓存的旧版 —— 强制 reload 一次（入口页服务端已设 no-store），拿到新版。
 * 用 sessionStorage 打标记，防止接口异常时无限刷新。
 */

function currentBuildHash(): string | null {
  const scripts = Array.from(document.querySelectorAll<HTMLScriptElement>('script[src]'));
  for (const s of scripts) {
    const m = s.src.match(/\/assets\/index-([A-Za-z0-9_-]+)\.js/);
    if (m) return m[1];
  }
  return null;
}

const FLAG = 'tangram-version-checked';

export async function checkForUpdate(): Promise<void> {
  // 清掉强制刷新留下的一次性参数，保持地址栏干净
  if (location.search.includes('_v=')) {
    const clean = new URL(location.href);
    clean.searchParams.delete('_v');
    history.replaceState(null, '', clean.toString());
  }

  const local = currentBuildHash();
  if (!local) return;
  // 同一标签页只检查一次，避免接口异常导致死循环
  if (sessionStorage.getItem(FLAG) === local) return;
  try {
    const res = await fetch('/api/version', { cache: 'no-store' });
    if (!res.ok) return;
    const { hash } = (await res.json()) as { hash?: string };
    sessionStorage.setItem(FLAG, local);
    if (hash && hash !== local) {
      // 缓存的旧页面：强制重新拉取入口页（已 no-store）→ 新 hash 资源。
      // 带上一次性参数，避免个别浏览器 reload 时仍命中磁盘缓存 ——
      // 「明明刷新了还是旧版」就是这么来的。
      const u = new URL(location.href);
      u.searchParams.set('_v', hash);
      location.replace(u.toString());
    }
  } catch {
    // 离线或接口不可用：静默跳过，不影响游戏
  }
}
