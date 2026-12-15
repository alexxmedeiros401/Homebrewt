import { SITE_URL } from '../../shared/seo-content.ts';

/**
 * Fires an async, non-blocking Bing / Yandex IndexNow submission whenever new
 * public threads or replies are published. Requires INDEXNOW_KEY in env.
 * Because ChatGPT Search relies heavily on Bing's index, IndexNow accelerates
 * AI citation freshness from days to minutes.
 */
export function getIndexNowKey(): string {
  return String(process.env.INDEXNOW_KEY || '').trim();
}

export function notifyIndexNow(paths: string[]): void {
  const key = getIndexNowKey();
  if (!key || paths.length === 0) return;

  const urlList = paths
    .map((p) => (p.startsWith('http') ? p : `${SITE_URL}${p.startsWith('/') ? '' : '/'}${p}`))
    .slice(0, 100);

  void fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host: new URL(SITE_URL).host,
      key,
      keyLocation: `${SITE_URL}/${key}.txt`,
      urlList,
    }),
  }).catch((err) => {
    console.warn('[IndexNow] Ping failed (non-fatal):', err?.message || err);
  });
}
