import { breakdownLabels, type PageRow, channel, DAY, utcDay, type AnalyticsReport, type Breakdown, type Metrics, type Touch } from '../../shared/analytics.ts';
import { dailyLimit, enabled, monthlyActivity, readWindow, type Entry, type Visit } from './analytics-store.ts';
import { queryAll } from './db.ts';
import { visibleForums } from './visibility.ts';

interface Member {
  timestamp?: number; reacted?: number; uploaded?: number; voted?: number;
  created: string; method: string; visitor: string | null;
  first_touch: string | null; last_touch: string | null;
  posted: number; started: number; replied: number;
  returned7: number; returned30: number;
}

function members(from: string) {
  return queryAll<Member>(`
    WITH public_threads AS (
      SELECT t.id, t.user_id FROM threads t JOIN ${visibleForums} f ON t.forum_id=f.id
      JOIN categories c ON f.category_id=c.id
      WHERE f.min_role_read='guest' AND c.min_role_read='guest'
    ), authors AS (
      SELECT DISTINCT p.user_id FROM posts p JOIN public_threads t ON p.thread_id=t.id
    ), starters AS (
      SELECT DISTINCT user_id FROM public_threads
    ), replies AS (
      SELECT DISTINCT t.user_id FROM posts p JOIN public_threads t ON p.thread_id=t.id WHERE p.user_id<>t.user_id
    ), reactors AS (
      SELECT DISTINCT x.user_id FROM reactions x JOIN posts p ON p.id=x.post_id JOIN public_threads t ON t.id=p.thread_id
    ), uploaders AS (
      SELECT DISTINCT x.user_id FROM media_items x JOIN public_threads t ON t.id=x.thread_id
    ), voters AS (
      SELECT DISTINCT x.user_id FROM poll_votes x JOIN polls p ON p.id=x.poll_id JOIN public_threads t ON t.id=p.thread_id
    )
    SELECT (x.user_id IS NOT NULL) AS reacted, (m.user_id IS NOT NULL) AS uploaded, (v.user_id IS NOT NULL) AS voted,
      CAST(strftime('%s',u.created_at) AS INTEGER)*1000 AS timestamp, substr(u.created_at,1,10) AS created, a.method, a.visitor, a.first_touch, a.last_touch,
      a.returned7, a.returned30, (p.user_id IS NOT NULL) AS posted,
      (s.user_id IS NOT NULL) AS started, (r.user_id IS NOT NULL) AS replied
    FROM member_acquisition a JOIN users u ON a.user_id=u.id
    LEFT JOIN reactors x ON x.user_id=u.id
    LEFT JOIN uploaders m ON m.user_id=u.id
    LEFT JOIN voters v ON v.user_id=u.id
    LEFT JOIN authors p ON u.id=p.user_id
    LEFT JOIN starters s ON u.id=s.user_id
    LEFT JOIN replies r ON u.id=r.user_id
    WHERE u.created_at >= ? ORDER BY u.created_at, u.id`, from);
}

function blank(): Metrics {
  return { visitors: 0, acquired: 0, sessions: 0, views: 0, signups: 0, converted: 0,
    engaged: 0, join: 0, submitted: 0, reacted: 0, uploaded: 0, voted: 0,
    posted: 0, started: 0, replied: 0, day7: 0, eligible7: 0, day30: 0, eligible30: 0 };
}

function pageReport(events: Entry[]) {
  const groups = new Map<string, { row: PageRow; ttfb: number[]; fcp: number[] }>();
  for (const event of events) {
    if (!('stats' in event) || !event.stats) continue;
    const s = event.stats;
    const name = groups.size >= 200 && !groups.has(s.page) ? 'Other pages' : s.page;
    if (!groups.has(name)) groups.set(name, { ttfb: [], fcp: [], row: {
      name, views: 0, seconds: 0, clicks: 0, outbound: 0, deep: 0, engaged: 0,
      joins: 0, submissions: 0, errors: 0, google: 0, apple: 0, ttfb: null, fcp: null,
    } });
    const { row, ttfb, fcp } = groups.get(name)!;
    row.views++;
    row.seconds += s.seconds;
    row.engaged += Number(s.seconds >= 10);
    row.deep += Number(s.depth >= 75);
    row.clicks += s.clicks;
    row.outbound += s.outbound;
    row.joins += Number(s.join);
    row.submissions += Number(s.submitted);
    row.google += Number(s.google);
    row.apple += Number(s.apple);
    row.errors += Number(s.error);
    if (s.ttfb) ttfb.push(s.ttfb);
    if (s.fcp) fcp.push(s.fcp);
  }
  const p75 = (samples: number[]) => samples.sort((a,b) => a-b)[Math.ceil(samples.length * .75) - 1] ?? null;
  return Array.from(groups.values(), ({ row, ttfb, fcp }) => ({ ...row, ttfb: p75(ttfb), fcp: p75(fcp) }))
    .sort((a,b) => b.views - a.views);
}

function signupDelay(member: Member, visit?: Visit) {
  if (!member.timestamp || !visit) return 'Unknown';
  const elapsed = member.timestamp - visit.since;
  return elapsed < -60000 ? 'Unknown' : elapsed < 60000 ? 'Under 1 minute' : elapsed < 600000 ? '1 to 10 minutes'
    : elapsed < 3600000 ? '10 to 60 minutes' : elapsed < DAY ? '1 to 24 hours' : elapsed < 7 * DAY ? '1 to 7 days' : '7+ days';
}

export function aggregate(events: Entry[], accounts: Member[], days: number, model: 'first' | 'last', now: number, capped: boolean) {
  const trend = Array.from({ length: days }, (_, index) => ({
    day: utcDay(now - (days - 1 - index) * DAY), views: 0, signups: 0, bots: 0,
  }));
  const byDay = new Map(trend.map(row => [row.day, row]));
  const total = blank();
  const methods: Record<string, number> = {};
  const signals: Record<string, number> = {};
  const bots: Record<string, number> = {};
  const dimensions = Object.keys(breakdownLabels) as Breakdown[];
  const groups = new Map(dimensions.map(d => [d, new Map<string, Metrics>()]));
  const truncated = new Set<Breakdown>();
  const buckets = (touch?: Touch, visit?: Visit, delay?: string) => {
    const date = visit && new Date(visit.at);
    const names: Partial<Record<Breakdown, string | undefined>> = {
      ...touch, channel: touch && channel(touch), campaign: touch && (touch.campaign || 'Untagged'),
      combination: touch && [touch.source, touch.medium || 'none', touch.campaign || 'none'].join(' / '),
      country: visit?.country, device: visit?.device, language: visit?.stats?.language, screen: visit?.stats?.screen,
      navigation: visit?.stats?.navigation, browser: visit?.browser, os: visit?.os, delay,
      hour: date?.toISOString().slice(11, 13), weekday: date && ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][date.getUTCDay()],
    };
    return [total, ...dimensions.map(dim => {
      const group = groups.get(dim)!;
      let key = names[dim] || (dim === 'delay' ? 'No matched signup' : touch ? 'Unknown' : 'Unattributed');
      if (group.size >= 100 && !group.has(key)) { key = 'Other values'; truncated.add(dim); }
      if (!group.has(key)) group.set(key, blank());
      return group.get(key)!;
    })];
  };
  const visitors = new Map<string, { visit: Visit; sessions: Set<string>; views: number; engaged: boolean; join: boolean; submitted: boolean }>();
  let todayEvents = 0;
  const speeds = new Map<string, number>();
  const failures = new Map<number, number>();
  for (const item of events) {
    const row = byDay.get(utcDay(item.at));
    if (!row) continue;
    if (row.day === utcDay(now)) todayEvents++;
    const minute = Math.floor(item.at / 60000);
    if ('signal' in item) {
      signals[item.signal] = (signals[item.signal] || 0) + 1;
      if (item.bot) bots[item.bot] = (bots[item.bot] || 0) + 1;
      if (item.signal !== 'Failed registration attempts') row.bots++;
      else failures.set(minute, (failures.get(minute) || 0) + 1);
      continue;
    }
    const bucket = item.session + '/' + minute;
    speeds.set(bucket, (speeds.get(bucket) || 0) + item.views);
    row.views += item.views;
    const seen = visitors.get(item.visitor) ?? { visit: item, sessions: new Set<string>(), views: 0, engaged: false, join: false, submitted: false };
    if (model === 'first' ? item.at < seen.visit.at : item.at > seen.visit.at) seen.visit = item;
    seen.sessions.add(item.session);
    seen.views += item.views;
    seen.engaged ||= (item.stats?.seconds ?? 0) >= 10;
    seen.join ||= Boolean(item.stats?.join);
    seen.submitted ||= Boolean(item.stats?.submitted);
    visitors.set(item.visitor, seen);
  }
  const rapid = [...speeds.values()].filter(count => count >= 20).length;
  const failed = [...failures.values()].filter(count => count >= 5).length;
  if (rapid) signals['Sessions with 20+ views in a minute, per minute'] = rapid;
  if (failed) signals['Minutes with 5+ failed registrations'] = failed;
  const converted = new Map<string, { touch: Touch; delay: string }>();
  let missing = 0;
  for (const member of accounts) {
    const row = byDay.get(member.created);
    if (!row) continue;
    row.signups++;
    methods[member.method] = (methods[member.method] || 0) + 1;
    const raw = model === 'first' ? member.first_touch : member.last_touch;
    const touch: Touch | undefined = raw ? JSON.parse(raw) : undefined;
    if (!touch) missing++;
    const seen = member.visitor ? visitors.get(member.visitor) : undefined;
    const delay = signupDelay(member, seen?.visit);
    if (seen && member.visitor && touch && !converted.has(member.visitor)) converted.set(member.visitor, { touch, delay });
    const age = (Date.parse(utcDay(now)) - Date.parse(member.created)) / DAY;
    for (const b of buckets(touch, seen?.visit, delay)) {
      b.signups++;
      b.reacted += member.reacted ?? 0;
      b.uploaded += member.uploaded ?? 0;
      b.voted += member.voted ?? 0;
      b.posted += member.posted;
      b.started += member.started;
      b.replied += member.replied;
      if (touch && age >= 7) { b.eligible7++; b.day7 += member.returned7; }
      if (touch && age >= 30) { b.eligible30++; b.day30 += member.returned30; }
    }
  }
  for (const [key, v] of visitors) {
    // Freeze a converting visitor's channel at signup, even if they return later from another source.
    for (const b of buckets(converted.get(key)?.touch ?? v.visit[model], v.visit, converted.get(key)?.delay)) {
      b.visitors++;
      b.engaged += Number(v.engaged);
      b.join += Number(v.join);
      b.submitted += Number(v.submitted);
      b.views += v.views;
      b.sessions += v.sessions.size;
      if (v.visit.since >= Date.parse(trend[0].day)) {
        b.acquired++;
        if (converted.has(key)) b.converted++;
      }
    }
  }
  const rows = {} as AnalyticsReport['rows'];
  for (const [dimension, group] of groups) {
    rows[dimension] = Array.from(group, ([name, values]) => ({ name, ...values }))
      .sort((a,b) => b.signups - a.signups || b.visitors - a.visitors || a.name.localeCompare(b.name));
  }
  return { pages: pageReport(events), truncated: [...truncated], total, rows, trend, methods, signals, bots, missing, capped, todayEvents, dailyLimit: dailyLimit(),
    from: trend[0].day, to: utcDay(now), enabled: enabled(), edge: Boolean(process.env.HB_ANALYTICS_EDGE_KEY) };
}

export async function report(days: number, model: 'first' | 'last'): Promise<AnalyticsReport> {
  const now = Date.now();
  const from = utcDay(now - (days - 1) * DAY);
  const [{ events, capped }, months] = await Promise.all([readWindow(from, utcDay(now)), monthlyActivity(now)]);
  const data = aggregate(events, members(from), days, model, now, capped);
  // These are site-wide review hints. No address, post text or individual identity is exported.
  const bursts = queryAll(`SELECT 1 FROM member_acquisition a JOIN users u ON u.id=a.user_id
    WHERE u.created_at>=? GROUP BY substr(u.created_at,1,16) HAVING COUNT(*)>=5`, from);
  const repeats = queryAll(`SELECT 1 FROM posts p JOIN member_acquisition a ON a.user_id=p.user_id
    JOIN threads t ON p.thread_id=t.id JOIN ${visibleForums} f ON f.id=t.forum_id
    JOIN categories c ON c.id=f.category_id WHERE p.created_at>=? AND f.min_role_read='guest' AND c.min_role_read='guest'
    GROUP BY p.user_id, substr(p.created_at,1,16) HAVING COUNT(*)>=5`, from);
  if (bursts.length) data.signals['Minutes with 5+ registrations'] = bursts.length;
  if (repeats.length) data.signals['Member bursts of 5+ public posts per minute'] = repeats.length;
  const cohorts = queryAll<Pick<Metrics, 'signups' | 'day7' | 'day30' | 'eligible7' | 'eligible30'> & { month: string }>(`
    SELECT substr(u.created_at,1,7) AS month, COUNT(*) AS signups,
      SUM(a.first_touch IS NOT NULL AND u.created_at < date('now','-7 days')) AS eligible7,
      SUM(a.first_touch IS NOT NULL AND u.created_at < date('now','-30 days')) AS eligible30,
      SUM(a.returned7 AND u.created_at < date('now','-7 days')) AS day7,
      SUM(a.returned30 AND u.created_at < date('now','-30 days')) AS day30
    FROM member_acquisition a JOIN users u ON a.user_id=u.id
    WHERE u.created_at >= ? AND u.created_at < date('now') GROUP BY substr(u.created_at,1,7)`,
    months[months.length-1].month + '-01');
  const history = months.map(m => ({ ...blank(), ...m, ...cohorts.find(c => c.month === m.month) }))
    .filter(m => m.days || m.signups);
  return { ...data, history };
}
