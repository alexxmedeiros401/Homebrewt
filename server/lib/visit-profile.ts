import { isIP } from 'node:net';
import { campaignTag, DAY } from '../../shared/analytics.ts';
import { cleanReferrer, visitPath, type VisitProfile } from '../../shared/visits.ts';

export type Network = {
  ip?: string;
  geo?: { city?: string; country?: { code?: string; name?: string }; subdivision?: { name?: string; code?: string }; timezone?: string };
};

const text = (s: unknown, limit = 100) => typeof s === 'string' ? s.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, limit) : '';
export function clientFamily(ua: string, ipad = false) {
  const os = /Android/i.test(ua) ? 'Android' : ipad || /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows'
    : /CrOS/i.test(ua) ? 'ChromeOS' : /Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Other';
  const browser = /Instagram|FBAN|FBAV|; wv\)/i.test(ua) ? 'In-app' : /Edg(?:e|A|iOS)?\//i.test(ua) ? 'Edge'
    : /Firefox|FxiOS/i.test(ua) ? 'Firefox' : /SamsungBrowser/i.test(ua) ? 'Samsung Internet'
    : /OPR\//i.test(ua) ? 'Opera' : /Chrome|CriOS/i.test(ua) ? 'Chrome family' : /Safari/i.test(ua) ? 'Safari' : 'Other';
  return { os, browser };
}

function deviceInfo(ua: string, ipad: boolean) {
  const { os, browser } = clientFamily(ua, ipad);
  const device = ipad || /iPad|Tablet|Kindle|Silk\/|PlayBook/i.test(ua) || (/Android/i.test(ua) && !/Mobi/i.test(ua))
    ? 'Tablet' : /Mobi|iPhone|iPod|Windows Phone/i.test(ua) ? 'Mobile' : 'Desktop';
  const version = (pattern: RegExp) => ua.match(pattern)?.[1]?.replaceAll('_', '.') || '';
  const osVersion = version(/(?:Android[ /]|Windows NT |(?:CPU (?:iPhone )?OS|iPhone OS|Mac OS X) |CrOS \S+ |Linux )[\s]*([0-9._]+)/i);
  const browserVersion = version(/(?:Edg(?:e|A|iOS)?|SamsungBrowser|OPR|FxiOS|Firefox|FBAV|Instagram)[ /]([\d.]+)/i)
    || version(/(?:Chrome|CriOS|Version)\/([\d.]+)/i);
  return { os, osVersion, browser, browserVersion, device };
}

export function profile(data: Record<string, unknown>, network: Network, userAgent: string, now: number): VisitProfile | undefined {
  const path = visitPath(data.path);
  if (!path) return;
  const agent = text(userAgent, 1024);
  const { ip, geo } = network;
  const referrer = cleanReferrer(data.referrer);
  const valid = (s: unknown, pattern: RegExp) => typeof s === 'string' && pattern.test(s) ? s : '';
  const started = typeof data.started === 'number' && Number.isSafeInteger(data.started) &&
    Math.abs(now - data.started) < DAY ? Math.min(now, data.started) : now;
  const elapsed = typeof data.elapsed === 'number' && Number.isSafeInteger(data.elapsed) && data.elapsed > 0
    ? Math.min(data.elapsed, DAY) : 0;
  return {
    ...deviceInfo(agent, data.touchMac === true && /Macintosh/i.test(agent)),
    agent, ip: typeof ip === 'string' && isIP(ip) ? ip : '', city: text(geo?.city),
    region: text(geo?.subdivision?.name || geo?.subdivision?.code),
    country: valid(geo?.country?.code, /^[A-Z]{2}$/), countryName: text(geo?.country?.name),
    screen: valid(data.screen, /^[1-9]\d{0,4}x[1-9]\d{0,4}$/),
    timezone: valid(data.timezone, /^[a-zA-Z0-9_+\-/]{1,64}$/) || text(geo?.timezone),
    language: valid(data.language, /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{1,8}){0,4}$/),
    source: campaignTag('source', data.source), medium: campaignTag('medium', data.medium),
    campaign: campaignTag('campaign', data.campaign), username: '',
    referrer, domain: referrer ? new URL(referrer).hostname.replace(/^www\./, '') : '',
    path, started, ended: Math.min(now, started + elapsed), returning: data.returning === true,
  };
}

// Only a real, unexpired session can supply a member name. No auth tokens enter analytics storage.
export async function memberName(cookie: string) {
  const token = cookie.match(/(?:^|;\s*)hb_session=([0-9a-f]{64})(?:;|$)/)?.[1];
  if (!token) return '';
  const { IS_NETLIFY, loadNetlifyDb, queryOne } = await import('./db.ts');
  if (IS_NETLIFY) await loadNetlifyDb();
  const member = queryOne<{ username: string; role: string }>(
    `SELECT u.username, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND datetime(s.expires_at) > datetime('now') AND u.is_banned = 0`, token);
  if (member?.role === 'admin' || member?.role === 'moderator') return null;
  return member?.username || '';
}
