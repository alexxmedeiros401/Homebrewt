import { DAY, utcDay } from '../../shared/analytics.ts';
import type { VisitHistory, VisitProfile, VisitResults, VisitRow } from '../../shared/visits.ts';
import { digest, readWindow, type Entry } from './analytics-store.ts';

type Filters = { from: string; to: string; country: string; device: string; referrer: string; page: number; session: string };
export function visitFilters(query: Record<string, unknown>, now = Date.now()): Filters | null {
  const { from, to, country = '', device = '', referrer = '', page = '1', session = '' } = query;
  const day = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) &&
    Number.isFinite(Date.parse(v)) && utcDay(Date.parse(v)) === v;
  if (!day(from) || !day(to) || from > to || from < utcDay(now - 30 * DAY) || to > utcDay(now) ||
      typeof country !== 'string' || country.length > 100 || typeof device !== 'string' || device.length > 30 ||
      typeof referrer !== 'string' || referrer.length > 220 || typeof session !== 'string' ||
      (session && !/^[a-f0-9]{32}$/.test(session)) || typeof page !== 'string' || !/^[1-9]\d{0,5}$/.test(page)) return null;
  return { from, to, country: country.trim().toLowerCase(), device, referrer: referrer.trim().toLowerCase(), page: +page, session };
}

function top(values: string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const label of values) counts.set(label, (counts.get(label) || 0) + 1);
  return [...counts].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5);
}

export function groupVisits(events: Entry[], filters: Filters, capped: boolean): VisitResults | VisitHistory {
  const bySession = new Map<string, VisitRow>();
  const selected = new Set<string>();
  const history: VisitProfile[] = [];
  events.sort((a,b) => a.at - b.at);
  for (const e of events) {
    if ('signal' in e && e.signal === 'Failed registration attempts') continue;
    const session = 'session' in e ? e.session : digest('bot:' + e.id);
    if (filters.session && session !== filters.session) continue;
    const p = e.profile;
    const day = utcDay(e.at);
    if (day >= filters.from && day <= filters.to) selected.add(session);
    if (filters.session) { if (p) history.push(p); continue; }
    const row = bySession.get(session) || {
      session, bot: 'signal' in e ? e.signal + (e.bot ? ' · ' + e.bot : '') : '',
      start: e.at, end: e.at, views: 0, landing: p?.path || '', exit: '', profile: p,
    };
    row.views += 'views' in e ? e.views : 1;
    row.end = Math.max(row.end, p?.ended ?? e.at);
    row.exit = p?.path || '';
    if (p?.username && row.profile && !row.profile.username) row.profile = { ...row.profile, username: p.username };
    bySession.set(session, row);
  }
  if (filters.session) {
    const offset = (filters.page - 1) * 50;
    return selected.has(filters.session) ? { pages: history.slice(offset, offset + 50), total: history.length } : { pages: [], total: 0 };
  }
  const matches = [...bySession.values()].filter(r => {
    if (!selected.has(r.session)) return false;
    const p = r.profile;
    return (!filters.device || p?.device === filters.device) &&
      (!filters.country || (filters.country.length === 2 ? p?.country.toLowerCase() === filters.country : p?.countryName.toLowerCase().includes(filters.country))) &&
      (!filters.referrer || (p && (p.referrer || 'Direct').toLowerCase().includes(filters.referrer)));
  }).sort((a,b) => b.start - a.start);
  const people = matches.filter(r => !r.bot && r.profile);
  const pages = Math.max(1, Math.ceil(matches.length / 20));
  const page = Math.min(pages, filters.page);
  return {
    rows: matches.slice((page - 1) * 20, page * 20), total: matches.length, page, pages, capped,
    countries: top(people.map(r => r.profile!.countryName || r.profile!.country || 'Unknown')),
    referrers: top(people.map(r => r.profile!.domain || 'Direct')),
    devices: top(people.map(r => r.profile!.device)),
    average: people.length ? people.reduce((sum,r) => sum + r.end - r.start, 0) / people.length : null,
  };
}

export async function visitReport(filters: Filters) {
  // Include boundary pages for visits spanning midnight, then filter by the requested activity dates.
  const from = utcDay(Math.max(Date.now() - 30 * DAY, Date.parse(filters.from) - DAY));
  const to = utcDay(Math.min(Date.now(), Date.parse(filters.to) + DAY));
  const { events, capped } = await readWindow(from, to);
  return groupVisits(events, filters, capped);
}
