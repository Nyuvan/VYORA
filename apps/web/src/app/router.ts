import { useEffect, useState } from 'react';

export type Route = 'home' | 'demo';

function readRoute(): Route {
  if (typeof window === 'undefined') return 'home';
  const path = window.location.pathname.replace(/\/+$/, '');
  return path === '/demo' || path.endsWith('/demo') ? 'demo' : 'home';
}

/** Tiny two-route history router. No dependency, works with Vite's SPA fallback. */
export function useRoute(): { route: Route; navigate: (to: Route) => void } {
  const [route, setRoute] = useState<Route>(readRoute);

  useEffect(() => {
    const onPop = () => setRoute(readRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (to: Route) => {
    const target = to === 'demo' ? '/demo' : '/';
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRoute(to);
    window.scrollTo(0, 0);
  };

  return { route, navigate };
}
