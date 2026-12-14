import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/baloo-2/latin-400.css';
import '@fontsource/baloo-2/latin-500.css';
import '@fontsource/baloo-2/latin-600.css';
import './styles.css';
import { App } from './App';
import { ErrorBoundary } from '@ui/ErrorBoundary';
import { checkForUpdate } from './versionGuard';

function fatal(message: string) {
  const el = document.createElement('pre');
  el.style.cssText =
    'position:fixed;inset:0;z-index:9999;margin:0;padding:16px;background:#fff;color:#b91c1c;font:12px/1.5 monospace;white-space:pre-wrap;overflow:auto';
  el.textContent = `启动失败：\n${message}`;
  document.body.appendChild(el);
}

window.addEventListener('error', (e) => {
  if (e.message && /Loading|chunk|module/i.test(e.message)) fatal(e.message);
});
window.addEventListener('unhandledrejection', (e) => {
  const msg = String((e.reason && (e.reason.stack || e.reason.message)) || e.reason);
  if (/chunk|Loading|module|Failed to fetch/i.test(msg)) fatal(msg);
});

// 若检测到页面是缓存的旧版（hash 不匹配），自动 reload 拉新版
void checkForUpdate();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
