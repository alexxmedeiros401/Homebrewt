import { memberName, profile, type Network } from './visit-profile.ts';
import { publicPage } from '../../shared/analytics.ts';
import { randomUUID } from 'node:crypto';
import { append, botCategory, botName, enabled, visit } from './analytics-store.ts';

export async function collect(raw: string, headers: Headers, network: Network = {}, local = false) {
  if (!enabled()) return 204;
  if (raw.length > 8192 || !/^application\/json\b/i.test(headers.get('content-type') || '')) return 400;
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
      const at = Date.now();
      const details = profile({ ...body, path: publicPage(String(body.path || '')) }, body.network || {}, String(body.agent || ''), at);
      await append({ id: randomUUID(), at, signal: category, bot: botName(String(body?.agent)), profile: details });
    } else {
      if (headers.get('sec-gpc') === '1' || headers.get('dnt') === '1') return 204;
      const now = Date.now();
      const event = visit(body, ua, network.geo?.country?.code || '', now);
      if (!event) return 400;
      const cookie = headers.get('cookie') || '';
      if (body.profile) {
        if (!/(?:^|;\s*)hb_metrics=v3(?:;|$)/.test(cookie)) return 204;
        const details = profile(body.profile, network, ua, now);
        if (!details || !event.stats || publicPage(details.path) !== event.stats.page) return 400;
        event.at = details.started;
        event.profile = details;
        event.device = details.device;
        event.os = details.os;
        event.browser = details.browser;
      }
      const bot = botCategory(headers.get('netlify-agent-category') || '', ua);
      if (bot) {
        if (event.profile && !(key && /^(ai-agent|crawler|page-preview)/.test(headers.get('netlify-agent-category') || ''))) {
          await append({ id: event.id, at: event.at, signal: bot, bot: botName(ua), profile: event.profile });
        }
        return 204;
      }
      if (event.profile) {
        const username = await memberName(cookie);
        if (username === null) return 204;
        event.profile.username = username;
      }
      await append(event);
    }
    return 204;
  } catch {
    console.warn('[Analytics] Collection unavailable');
    return 503;
  }
}
