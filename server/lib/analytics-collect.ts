import { randomUUID } from 'node:crypto';
import { append, botCategory, botName, enabled, visit } from './analytics-store.ts';

export async function collect(raw: string, headers: Headers, country = '', local = false) {
  if (!enabled()) return 204;
  if (raw.length > 4096 || !/^application\/json\b/i.test(headers.get('content-type') || '')) return 400;
  const origin = headers.get('origin');
  const ua = headers.get('user-agent') || '';
  const key = process.env.HB_ANALYTICS_EDGE_KEY;
  const edge = key && headers.get('x-hb-edge') === key;
  if (!edge && origin !== (process.env.HOMEBREWT_ORIGIN || 'https://homebrewt.com').replace(/\/$/, '') &&
      !(local && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin || ''))) return 403;
  let body;
  try { body = JSON.parse(raw); } catch { return 400; }
  try {
    if (edge) {
      const category = botCategory(String(body?.category), String(body?.agent));
      if (!category) return 400;
      await append({ id: randomUUID(), at: Date.now(), signal: category, bot: botName(String(body?.agent)) });
    } else {
      if (botCategory(headers.get('netlify-agent-category') || '', ua) ||
          headers.get('sec-gpc') === '1' || headers.get('dnt') === '1') return 204;
      const event = visit(body, ua, country);
      if (!event) return 400;
      await append(event);
    }
    return 204;
  } catch {
    console.warn('[Analytics] Collection unavailable');
    return 503;
  }
}
