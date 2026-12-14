import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'levels'; gameId: string }
  | { name: 'play'; gameId: string; levelId: string }
  | { name: 'settings' }
  | { name: 'notfound' };

export function parseHash(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '').replace(/\/$/, '');
  if (!clean) return { name: 'home' };
  const parts = clean.split('/');
  if (parts[0] === 'settings') return { name: 'settings' };
  if (parts[0] === 'g' && parts[1]) {
    if (parts[2] === 'play' && parts[3]) return { name: 'play', gameId: parts[1], levelId: parts[3] };
    return { name: 'levels', gameId: parts[1] };
  }
  return { name: 'notfound' };
}

export function href(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'levels':
      return `#/g/${route.gameId}`;
    case 'play':
      return `#/g/${route.gameId}/play/${route.levelId}`;
    case 'settings':
      return '#/settings';
    default:
      return '#/';
  }
}

export function navigate(route: Route) {
  const h = href(route);
  if (window.location.hash === h) return;
  window.location.hash = h;
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
