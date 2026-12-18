// Run before cached HTML for declared crawlers only. Forward public route context without cookies or unfiltered queries.
declare const Netlify: { env: { get(key: string): string | undefined } };
export default function observe(request: Request, context: { ip: string; geo?: { city?: string; country?: object; subdivision?: object; timezone?: string }; waitUntil(promise: Promise<unknown>): void }) {
  const url = new URL(request.url);
  const secret = Netlify.env.get('HB_ANALYTICS_EDGE_KEY');
  if (!secret || Netlify.env.get('HB_ANALYTICS') !== '1' || url.hostname !== 'homebrewt.com' ||
      request.method !== 'GET' || /^\/(?:api|\.netlify|assets|uploads|messages|settings|admin|search|bookmarks)(?:\/|$)/.test(url.pathname) ||
      /\.\w+$/.test(url.pathname)) return;
  const { city, country, subdivision, timezone } = context.geo || {};
  let referrer = '';
  try { referrer = new URL(request.headers.get('referer') || '').origin; } catch { /* Direct */ }
  context.waitUntil(fetch('https://homebrewt.com/api/analytics/collect', {
    method: 'POST', redirect: 'error',
    headers: { 'content-type': 'application/json', 'x-hb-edge': secret },
    body: JSON.stringify({
      category: request.headers.get('netlify-agent-category'), agent: request.headers.get('user-agent')?.slice(0, 1024),
      network: { ip: context.ip, geo: { city, country, subdivision, timezone } }, path: url.pathname.slice(0, 200), referrer,
      source: url.searchParams.get('utm_source'), medium: url.searchParams.get('utm_medium'), campaign: url.searchParams.get('utm_campaign'),
      language: request.headers.get('accept-language')?.split(/[,;]/)[0],
    }),
  }).catch(() => undefined));
}

export const config = { path: '/*', header: { 'netlify-agent-category': '(ai-agent|crawler|page-preview)' } };
