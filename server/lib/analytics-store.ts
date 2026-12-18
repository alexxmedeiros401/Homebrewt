import { clientFamily } from './visit-profile.ts';
import type { VisitProfile } from '../../shared/visits.ts';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { getStore } from '@netlify/blobs';
import { DAY, isId, parseJourney, publicPage, utcDay, type Touch, type PageStats } from '../../shared/analytics.ts';

export function enabled() {
  return process.env.HB_ANALYTICS !== '0' &&
    (!(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME) ||
      (process.env.HB_ANALYTICS === '1' && process.env.CONTEXT !== 'deploy-preview' && process.env.CONTEXT !== 'branch-deploy'));
}

export const digest = (key: string) => createHash('sha256').update(key).digest('hex').slice(0, 32);
export type Visit = {
  id: string; at: number; since: number; visitor: string; session: string; views: number;
  first: Touch; last: Touch; country: string; device: string;
  browser?: string; os?: string; stats?: PageStats; profile?: VisitProfile;
};
export type Signal = { id: string; at: number; signal: string; bot?: string; profile?: VisitProfile };
export type Entry = Visit | Signal;
export type Summary = { day: string; views: number; bots: number; sessions: number; visitors: number; capped: boolean };
export const SHARDS = 16;
export const dailyLimit = () => SHARDS * Math.max(1, Math.min(512, Math.floor(Number(process.env.HB_ANALYTICS_SHARD_LIMIT) || 256)));

export function botName(ua: string) {
  const names = ['Googlebot', 'bingbot', 'DuckDuckBot', 'YandexBot', 'Applebot', 'OAI-SearchBot',
    'GPTBot', 'ChatGPT-User', 'Claude-SearchBot', 'ClaudeBot', 'Claude-User', 'PerplexityBot',
    'Perplexity-User', 'Meta-ExternalAgent', 'facebookexternalhit', 'Twitterbot', 'Discordbot',
    'LinkedInBot', 'Slackbot', 'Bytespider', 'CCBot', 'Amazonbot', 'AhrefsBot', 'SemrushBot'];
  const lower = ua.toLowerCase();
  return names.find(name => lower.includes(name.toLowerCase())) || 'Other';
}

export function botCategory(category = '', ua = '') {
  if (/^page-preview/.test(category) || /facebookexternalhit|Twitterbot|Discordbot|Slackbot|LinkedInBot/i.test(ua)) return 'Link previews';
  if (/^ai-agent/.test(category) || /ChatGPT-User|Perplexity-User|Claude-User/i.test(ua)) return 'AI agents';
  if (/GPTBot|OAI-SearchBot|ClaudeBot|Claude-SearchBot|PerplexityBot|Google-Extended|Meta-ExternalAgent/i.test(ua)) return 'AI crawlers';
  if (/Googlebot|bingbot|Applebot|DuckDuckBot|YandexBot/i.test(ua)) return 'Search crawlers';
  if (/^crawler/.test(category) || /bot\b|crawler|spider/i.test(ua)) return 'Other crawlers';
  return '';
}

function pageStats(raw: Partial<PageStats> | null | undefined): PageStats | undefined {
  const page = typeof raw?.page === 'string' && publicPage(raw.page);
  if (!page || !raw) return;
  const count = (n: unknown, top: number) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= top ? n : 0;
  const one = (s: unknown, allowed: string[]) => typeof s === 'string' && allowed.includes(s) ? s : 'Unknown';
  return {
    page, seconds: count(raw.seconds, 60), depth: count(raw.depth, 100),
    clicks: count(raw.clicks,100), outbound: count(raw.outbound, 100),
    join: raw.join === true, submitted: raw.submitted === true, google: raw.google === true,
    apple: raw.apple === true, error: raw.error === true,
    screen: one(raw.screen, ['Small','Medium','Large']),
    navigation: one(raw.navigation, ['internal','navigate','reload','back_forward','prerender']),
    language: typeof raw.language === 'string' && /^[a-z]{2,3}$/.test(raw.language) ? raw.language : 'Unknown',
    ttfb: count(raw.ttfb, 60000) || undefined, fcp: count(raw.fcp, 60000) || undefined,
  };
}

export function visit(body: any, ua: string, country: string, now = Date.now()): Visit | undefined {
  if (!body || Object.keys(body).some(k => !['id','journey','session','views','stats','profile'].includes(k))) return;
  const journey = parseJourney(body.journey, now);
  const stats = pageStats(body.stats);
  if (!journey || !isId(body.id) || !isId(body.session) || body.views !== 1 || ('stats' in body && !stats)) return;
  return {
    ...clientFamily(ua), stats,
    id: body.id, at: now, since: Math.min(journey.since, now), visitor: digest(journey.id), session: digest(journey.id + body.session),
    first: journey.first, last: journey.last, views: body.views,
    country: /^[A-Z]{2}$/.test(country) ? country : 'Unknown',
    device: /iPad|Tablet/i.test(ua) ? 'Tablet' : /Mobi|Android|iPhone/i.test(ua) ? 'Mobile' : 'Desktop / other',
  };
}

function blobs() {
  return process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME
    ? getStore({ name: 'homebrewt-analytics', consistency: 'strong' }) : null;
}

// Local runs and tests use the same partition layout without a Netlify account.
const root = () => path.resolve('data', 'analytics');
function readFile(key: string) {
  const file = path.join(root(), key);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
}
function writeFile(key: string, value: unknown) {
  const file = path.join(root(), key);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + randomUUID();
  fs.writeFileSync(tmp, JSON.stringify(value));
  fs.renameSync(tmp, file);
}

export async function append(entry: Entry) {
  if (!enabled()) return false;
  const store = blobs();
  const key = 'events/' + utcDay(entry.at) + '/' + digest(entry.id)[0];
  // The same retry always reaches the same shard. Never overwrite a concurrent writer.
  for (let attempt = 0; attempt < 4; attempt++) {
    const prev = store ? await store.getWithMetadata(key, { type: 'json' }) : null;
    const events: Entry[] = (store ? prev?.data : readFile(key)) ?? [];
    const previous = events.find(e => e.id === entry.id);
    if (previous) {
      // A page opens immediately. Its final beacon updates the same view, even if the shard has filled.
      if (!('session' in previous) || !('session' in entry) || previous.session !== entry.session ||
          !previous.profile || !entry.profile || previous.profile.path !== entry.profile.path ||
          previous.profile.ended >= entry.profile.ended) return true;
      previous.profile.ended = entry.profile.ended;
      previous.profile.username ||= entry.profile.username;
      previous.stats = entry.stats;
    } else {
      if (events.length >= dailyLimit() / SHARDS) return false;
      events.push(entry);
    }
    if (!store) { writeFile(key, events); return true; }
    if (prev && !prev.etag) return false;
    const saved = await store.setJSON(key, events, prev ? { onlyIfMatch: prev.etag } : { onlyIfNew: true });
    if (saved.modified) {
      if (utcDay(entry.at) !== utcDay(Date.now())) await store.delete('compact/' + utcDay(entry.at));
      return true;
    }
  }
  return false;
}

export async function readDay(day: string) {
  const store = blobs();
  const shards: Entry[][] = await Promise.all(Array.from({ length: SHARDS }, async (_, i) => {
    const key = 'events/' + day + '/' + i.toString(16);
    return (store ? await store.get(key, { type: 'json' }) : readFile(key)) ?? [];
  }));
  return { events: shards.flat(), capped: shards.some(s => s.length >= dailyLimit() / SHARDS) };
}

export function summarize(day: string, events: Entry[], capped: boolean): Summary {
  const visits = events.filter((e): e is Visit => 'visitor' in e);
  return { day, views: visits.reduce((n,v) => n + v.views, 0), bots: events.filter(e => 'signal' in e && e.signal !== 'Failed registration attempts').length,
    visitors: new Set(visits.map(v => v.visitor)).size, sessions: new Set(visits.map(v => v.session)).size, capped };
}

async function daysWithData() {
  const store = blobs();
  if (!store) {
    const dir = path.join(root(), 'events');
    return fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  }
  const { blobs: files } = await store.list({ prefix: 'events/' });
  return [...new Set(files.map(f => f.key.split('/')[1]))];
}

export async function maintain(now = Date.now()) {
  const store = blobs();
  const today = utcDay(now);
  const cutoff = utcDay(now - 30 * DAY);
  const days = (await daysWithData()).filter(d => /^\d{4}-\d\d-\d\d$/.test(d) && d < today).sort();
  // Retry unfinished days on the next run. Never erase a partition without a durable summary.
  for (const day of days.slice(0, 40)) {
    const key = 'daily/' + day;
    const summary = store ? await store.get(key, { type: 'json' }) : readFile(key);
    if (!summary || day === utcDay(now - DAY)) {
      const { events, capped } = await readDay(day);
      const value = summarize(day, events, capped);
      // Closed UTC days are immutable. One compressed read per day keeps reporting bounded.
      if (store && day >= cutoff) {
        const compressed = gzipSync(JSON.stringify({ events, capped }));
        await store.set('compact/' + day, new Uint8Array(compressed).buffer);
      }
      const month = 'months/' + day.slice(0, 7);
      const prior = (store ? await store.get(month, { type: 'json' }) : readFile(month)) ?? {};
      const archive = { ...prior, [day]: value };
      if (store) await store.setJSON(month, archive);
      else writeFile(month, archive);
      if (store) await store.setJSON(key, value);
      else writeFile(key, value);
    }
    if (day < cutoff) {
      if (store) await store.delete('compact/' + day);
      await Promise.all(Array.from({ length: SHARDS }, async (_, i) => {
        const part = 'events/' + day + '/' + i.toString(16);
        if (store) await store.delete(part);
        else fs.rmSync(path.join(root(), part), { force: true });
      }));
      if (!store) fs.rmdirSync(path.join(root(), 'events', day));
    }
  }
}

export async function monthlyActivity(now: number) {
  const store = blobs();
  const date = new Date(now);
  const months = Array.from({ length: 12 }, (_, i) =>
    utcDay(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - i, 1)).slice(0, 7));
  return Promise.all(months.map(async month => {
    const key = 'months/' + month;
    const daily: Record<string, Summary> = (store ? await store.get(key, { type: 'json' }) : readFile(key)) ?? {};
    const values = Object.values(daily);
    return {
      month, days: values.length, views: values.reduce((n, day) => n + day.views, 0),
      bots: values.reduce((n, day) => n + day.bots, 0), capped: values.some(day => day.capped),
    };
  }));
}

export async function readWindow(from: string, to: string) {
  const store = blobs();
  const days = (await daysWithData()).filter(d => d >= from && d <= to).sort();
  const events: Entry[] = [];
  let capped = false;
  for (let start = 0; start < days.length; start += 4) {
    const parts = await Promise.all(days.slice(start, start + 4).map(async day => {
      const saved = store && day !== to ? await store.get('compact/' + day, { type: 'arrayBuffer' }) : null;
      return saved ? JSON.parse(gunzipSync(new Uint8Array(saved)).toString('utf8')) as Awaited<ReturnType<typeof readDay>> : readDay(day);
    }));
    for (const part of parts) {
      events.push(...part.events);
      capped ||= part.capped;
    }
  }
  return { events, capped };
}
