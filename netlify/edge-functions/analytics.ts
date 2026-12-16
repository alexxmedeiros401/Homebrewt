// Run before cached HTML for declared crawlers only. No visitor cookies or URLs leave this request.
declare const Netlify: { env: { get(key: string): string | undefined } };
export default function observe(request: Request, context: { waitUntil(promise: Promise<unknown>): void }) {
  const url = new URL(request.url);
  const secret = Netlify.env.get('HB_ANALYTICS_EDGE_KEY');
  if (!secret || Netlify.env.get('HB_ANALYTICS') !== '1' || url.hostname !== 'homebrewt.com' ||
      request.method !== 'GET' || /^\/(?:api|\.netlify|assets|uploads|messages|settings|admin|search|bookmarks)(?:\/|$)/.test(url.pathname) ||
      /\.\w+$/.test(url.pathname)) return;
  context.waitUntil(fetch('https://homebrewt.com/api/analytics/collect', {
    method: 'POST', redirect: 'error',
    headers: { 'content-type': 'application/json', 'x-hb-edge': secret },
    body: JSON.stringify({ category: request.headers.get('netlify-agent-category'), agent: request.headers.get('user-agent')?.slice(0, 300) }),
  }).catch(() => undefined));
}

export const config = { path: '/*', header: { 'netlify-agent-category': '(ai-agent|crawler|page-preview)' } };
