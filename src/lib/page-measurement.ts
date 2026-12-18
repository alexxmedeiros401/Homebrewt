import type { PageStats } from '../../shared/analytics';

// Open a view immediately, then update that same event when the page is hidden or closed.
// No interaction produces its own request. Never serialize targets, text, form values or hrefs.
export function measure(page: string, initial: boolean, send: (stats: PageStats, elapsed: number) => void, activity: () => void) {
  const start = performance.now();
  const nav = initial ? performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined : undefined;
  const stats: PageStats = {
    page, seconds: 0, depth: 0, clicks: 0, outbound: 0, join: false, submitted: false,
    google: false, apple: false, error: false,
    screen: innerWidth < 600 ? 'Small' : innerWidth < 1024 ? 'Medium' : 'Large',
    language: navigator.language.split('-')[0].toLowerCase(),
    navigation: initial ? nav?.type || 'navigate' : 'internal',
  };
  const controller = new AbortController();
  const { signal } = controller;
  let visible = !document.hidden;
  let since = start;
  let visibleMs = 0;
  function scroll() {
    if (!visible || document.documentElement.scrollHeight <= innerHeight || scrollY <= 0) return;
    stats.depth = Math.max(stats.depth, Math.min(100, Math.floor((scrollY + innerHeight) * 4 / document.documentElement.scrollHeight) * 25));
  }
  document.addEventListener('scroll', scroll, { signal, passive: true });
  document.addEventListener('click', e => {
    if (!e.isTrusted || !(e.target instanceof Element)) return;
    stats.clicks = Math.min(100, stats.clicks + 1);
    const link = e.target.closest('a');
    if (link instanceof HTMLAnchorElement && /^https?:$/.test(link.protocol) && link.origin !== location.origin) {
      stats.outbound = Math.min(100, stats.outbound + 1);
    }
  }, { signal, capture: true });
  window.addEventListener('hb-signup-step', e => {
    switch ((e as CustomEvent).detail) {
      case 'opened': stats.join = true; break;
      case 'submitted': stats.submitted = true; break;
      case 'google': stats.google = true; break;
      case 'apple': stats.apple = true; break;
      case 'error': stats.error = true; break;
      case 'created': checkpoint(); break;
    }
  }, { signal });
  function checkpoint() {
    if (!visible || signal.aborted) return;
    const now = performance.now();
    visibleMs += now - since;
    since = now;
    stats.seconds = Math.min(60, Math.floor(visibleMs / 1000));
    if (nav?.responseStart) stats.ttfb = Math.round(nav.responseStart);
    const fcp = initial && performance.getEntriesByName('first-contentful-paint')[0];
    if (fcp) stats.fcp = Math.round(fcp.startTime);
    activity();
    send(stats, Math.round(now - start));
  }
  function hide() { checkpoint(); visible = false; }
  function finish(discard = false) {
    if (!discard) checkpoint();
    controller.abort();
    clearInterval(timer);
    clearTimeout(sample);
  }
  const sample = setTimeout(checkpoint, 60000);
  const timer = setInterval(() => { if (visible) activity(); }, 60000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hide();
    else if (!visible) { visible = true; since = performance.now(); }
  }, { signal });
  window.addEventListener('pagehide', hide, { signal });
  send(stats, 0);
  return finish;
}

export function signupStep(step: 'opened' | 'submitted' | 'error' | 'google' | 'apple' | 'created') {
  window.dispatchEvent(new CustomEvent('hb-signup-step', { detail: step }));
}
