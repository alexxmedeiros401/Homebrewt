import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { BlobsServer } from '@netlify/blobs/server';
import { setEnvironmentContext } from '@netlify/blobs';
import handler from '../netlify/functions/collect.ts';
import { estimateCredits } from '../shared/analytics-cost.ts';
import { DAY, campaignFields, campaignUrl, channel, landingTouch, nextJourney, parseJourney, publicPage, utcDay } from '../shared/analytics.ts';
import { append, botCategory, digest, maintain, monthlyActivity, readDay, readWindow, visit } from '../server/lib/analytics-store.ts';
import { collect } from '../server/lib/analytics-collect.ts';

const now = Date.now() - 90 * DAY;
const first = landingTouch(new URL('https://homebrewt.com/guides?utm_source=reddit&utm_campaign=launch&q=private'), 'https://example.com')!;
const second = landingTouch(new URL('https://homebrewt.com/tools'), 'https://www.google.com/search?q=secret')!;
const journey = nextJourney(nextJourney(undefined, first, now, randomUUID()), second, now, randomUUID());
const body = { id: randomUUID(), session: randomUUID(), journey: JSON.stringify(journey), views: 1 };

test('Personal credit estimator rounds packs only after the spare allowance', () => {
  assert.equal(estimateCredits(100000,200,0,0,0,76).packs, 0);
  assert.equal(estimateCredits(100000,200,0,0,0,75).packs, 1);
  assert.equal(estimateCredits(100000,200,0,0,0,0).credits.toFixed(1), '75.6');
  assert.deepEqual(estimateCredits(0,0,24,2,0,0), { credits: 500, packs: 1 });
  assert.deepEqual(estimateCredits(0,0,24,2,1,0), { credits: 515, packs: 2 });
});

test('campaign, direct return, OAuth and private routes', () => {
  assert.deepEqual(first, { source: 'reddit', campaign: 'launch', medium: '', landing: '/guides', referrer: 'example.com', evidence: 'Tagged' });
  assert.equal(channel(first), 'Communities');
  assert.equal(channel(second), 'Organic search');
  assert.equal(channel({ ...first, source: 'chatgpt.com' }), 'AI referrals');
  assert.equal(channel({ ...first, source: 'homebrew_arcade' }), 'Homebrew Arcade');
  assert.equal(channel({ ...first, medium: 'paid_social' }), 'Paid');
  for (const ref of ['', 'https://accounts.google.com', 'https://appleid.apple.com', 'https://homebrewt.com']) {
    const direct = landingTouch(new URL('https://homebrewt.com/'), ref)!;
    assert.equal(direct.source, 'direct');
    assert.deepEqual(nextJourney(journey, direct, now, randomUUID()), journey);
  }
  assert.equal(parseJourney(body.journey, now + 30 * DAY), undefined);
  for (const path of ['/settings','/search','/messages','/u/Admin','/admin','/f/pipeline-vault','//other.com']) {
    assert.equal(publicPage(path), '');
  }
  assert.equal(publicPage('/t/never-log-this-title'), '/t/thread');
  for (const path of ['/start','/members','/upgrades']) assert.equal(publicPage(path),path);
  assert.equal(visit({ ...body, signup: true }, '', '', now), undefined);
  assert.equal(visit({ ...body, views: 500 }, '', '', now), undefined);
  assert.equal(botCategory('crawler', 'Googlebot'), 'Search crawlers');
  assert.equal(botCategory('ai-agent;user'), 'AI agents');
  assert.equal(botCategory('', 'GPTBot'), 'AI crawlers');
  assert.equal(botCategory('page-preview'), 'Link previews');
});

test('all campaign dimensions round-trip with bounded payloads and no click identifiers', () => {
  const fields = Object.fromEntries(campaignFields.map(([key], i) => [key, 'z'.repeat(i < 3 ? 48 : 28)]));
  const full = campaignUrl('/boards/category/' + 'a'.repeat(80), fields);
  const url = new URL(full + '&ttclid=do-not-retain-this&q=secret');
  const touch = landingTouch(url, 'https://' + 'a'.repeat(42) + '.' + 'b'.repeat(42) + '.com/private?q=bad')!;
  for (const [key] of campaignFields) assert.equal(touch[key], fields[key]);
  assert.equal(touch.marker, 'ttclid');
  const data = JSON.stringify(nextJourney(undefined, touch, now, randomUUID()));
  assert.ok(encodeURIComponent(data).length < 3800);
  assert.ok(JSON.stringify({ ...body, journey: data }).length < 3500);
  assert.deepEqual(parseJourney(data, now)?.last, touch);
  assert.doesNotMatch(data, /do-not-retain|secret|private/);
  assert.equal(campaignUrl('/admin', fields), '');
  assert.equal(campaignUrl('/', { ...fields, term: 'person@example.org' }), '');
  assert.equal(campaignUrl('/', { ...fields, partner: randomUUID() }), '');
  const parse = (q: string, ref = '') => landingTouch(new URL('https://homebrewt.com/?' + q), ref)!;
  assert.equal(channel(parse('utm_source=chatgpt.com')), 'AI referrals');
  assert.equal(channel(parse('', 'https://thehomebrewarcade.com/game')), 'Homebrew Arcade');
  assert.equal(channel(parse('fbclid=unknown')), 'Social');
  assert.equal(channel(parse('UTM_SOURCE=instagram&utm_medium=organic_social&ttclid=test')), 'Social');
  assert.equal(channel(parse('', 'https://mail.google.com')), 'Email');
  assert.equal(channel(parse('', 'https://www.google.co.uk')), 'Organic search');
  assert.equal(parse('utm_source=reddit&utm_source=foo').source, 'direct');
  for (const key of ['gclid','wbraid','gbraid','msclkid','rdt_cid','ttclid','twclid','li_fat_id']) {
    const entry = parse(key + '=do-not-store');
    assert.equal(channel(entry), 'Paid');
    assert.equal(entry.marker, key);
    assert.ok(!JSON.stringify(entry).includes('do-not-store'));
  }
});

test('local collector, conversion, deduplication, volume cap, expiry and outage behavior', async () => {
  const cwd = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), 'hb-metrics-'));
  const env = { ...process.env };
  try {
    process.chdir(dir);
    Object.assign(process.env, { HB_ANALYTICS: '1', NETLIFY: '', AWS_LAMBDA_FUNCTION_NAME: '',
      HOMEBREWT_ORIGIN: 'https://homebrewt.com', HB_ANALYTICS_EDGE_KEY: 'test-key', HB_ANALYTICS_SHARD_LIMIT: '1' });
    const { aggregate } = await import('../server/lib/analytics-report.ts');
    const raw = JSON.stringify({ ...body, journey: JSON.stringify({ ...journey, since: Date.now() }) });
    const h = new Headers({ 'content-type': 'application/json', origin: 'https://unrelated.example' });
    assert.equal(await collect(raw, h), 403);
    h.set('origin', 'https://homebrewt.com');
    assert.equal(await collect('{"method":"signup"}', h), 400);
    h.set('sec-gpc', '1');
    assert.equal(await collect(raw, h), 204);
    const today = utcDay(Date.now());
    assert.equal((await readDay(today)).events.length, 0);
    h.delete('sec-gpc');
    assert.equal(await collect(raw, h), 204);
    assert.equal(await collect(raw, h), 204);
    assert.equal((await readDay(today)).events.length, 1);
    h.set('x-hb-edge', 'test-key');
    delete process.env.HB_ANALYTICS_SHARD_LIMIT;
    assert.equal(await collect('{"category":"crawler","agent":"Googlebot"}', h), 204);
    assert.equal((await readDay(today)).events.length, 2);
    const view = visit(body, 'Mobile', 'US', now)!;
    assert.equal(view.visitor, digest(journey.id));
    assert.ok(!JSON.stringify(view).includes(journey.id));
    const account = { method: 'google', visitor: view.visitor, created: utcDay(now),
      first_touch: JSON.stringify(first), last_touch: JSON.stringify(second),
      posted: 1, started: 1, replied: 0, returned7: 1, returned30: 0 };
    const views = [view, { ...view, at: now + 1, id: randomUUID() }];
    const stats = { page: '/t/public-thread', language: 'en', screen: 'Small', navigation: 'navigate',
      clicks: 3, seconds: 12, depth: 75, ttfb: 321, fcp: 500, join: true, submitted: true,
      raw: 'never-save', href: 'https://example.org/private', email: 'never-save' };
    assert.equal(visit({ ...body, stats: { page: '/settings' } }, '', '', now), undefined);
    const detailed = visit({ ...body, stats }, 'Mozilla/5.0 (Android) Chrome/120.0 Mobile', 'US', now)!;
    assert.ok(!JSON.stringify(detailed).includes('never-save'));
    assert.equal(detailed.stats?.page, '/t/thread');
    const metrics = aggregate([detailed], [{ ...account, timestamp: now + 120000, reacted: 1 }], 1, 'first', now, false);
    assert.equal(metrics.rows.os[0].name, 'Android');
    assert.equal(metrics.rows.source[0].engaged, 1);
    assert.equal(metrics.rows.delay[0].name, '1 to 10 minutes');
    assert.equal(metrics.rows.source[0].reacted, 1);
    assert.equal(metrics.rows.evidence[0].name, 'Tagged');
    assert.equal(metrics.pages[0].ttfb, 321);
    assert.equal(metrics.pages[0].deep, 1);
    assert.equal(metrics.total.submitted, 1);
    assert.equal(metrics.total.join, 1);
    const data = aggregate(views, [account, account], 31, 'last', now + 30 * DAY, false);
    assert.equal(data.total.sessions, 1);
    assert.equal(data.total.views, 2);
    assert.equal(data.total.visitors, 1);
    assert.equal(data.total.converted, 1);
    assert.equal(data.total.signups, 2);
    assert.equal(data.total.eligible30, 2);
    assert.equal(data.rows.source[0].name, 'google.com');
    const spike = aggregate(Array.from({ length: 20 }, () => view), [], 1, 'first', now, false);
    assert.equal(Object.values(spike.signals)[0], 1);
    assert.equal(spike.trend[0].bots, 0);
    assert.equal(aggregate(views, [account], 1, 'first', now, false).rows.source[0].name, 'reddit');
    process.env.HB_ANALYTICS_SHARD_LIMIT = '1';
    assert.equal(await append(view), true);
    let collision = randomUUID();
    while (digest(collision)[0] !== digest(view.id)[0]) collision = randomUUID();
    assert.equal(await append({ ...view, id: collision }), false);
    await maintain(now + 2 * DAY);
    assert.equal((await readWindow(utcDay(now), utcDay(now))).events.length, 1);
    const summary = join(dir, 'data', 'analytics', 'daily', utcDay(now));
    const saved = readFileSync(summary, 'utf8');
    assert.equal(JSON.parse(saved).views, 1);
    assert.ok(!saved.includes(view.visitor));
    await maintain(now + DAY * 31);
    await maintain(now + DAY * 32);
    assert.equal((await readDay(utcDay(now))).events.length, 0);
    assert.equal(readFileSync(summary, 'utf8'), saved);
    assert.equal((await monthlyActivity(now + DAY * 32)).find(row => row.month === utcDay(now).slice(0,7))?.views, 1);
    process.env.HB_ANALYTICS = '0';
    assert.equal(await append(view), false);
    assert.equal(existsSync(join(dir, 'data', 'analytics', 'events', utcDay(now))), false);
  } finally {
    process.chdir(cwd);
    process.env = env;
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});

test('Netlify collector and scheduled compaction with disposable local Blobs', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hb-blobs-'));
  const token = randomUUID();
  const server = new BlobsServer({ directory: dir, token });
  const env = { ...process.env };
  try {
    const { port } = await server.start();
    const base = 'http://127.0.0.1:' + port;
    Object.assign(process.env, { NETLIFY: 'true', HB_ANALYTICS: '1', CONTEXT: 'production',
      HOMEBREWT_ORIGIN: 'https://homebrewt.com', HB_ANALYTICS_SHARD_LIMIT: '256' });
    setEnvironmentContext({ siteID: randomUUID(), token, edgeURL: base, uncachedEdgeURL: base, apiURL: base });
    const today = Date.now();
    const send = () => handler(new Request('https://homebrewt.com/api/analytics/collect', {
      method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://homebrewt.com' },
      body: JSON.stringify({ ...body, journey: JSON.stringify({ ...journey, since: today }) }),
    }), { geo: { country: { code: 'US' } } });
    assert.equal((await send()).status, 204);
    assert.equal((await send()).status, 204);
    const day = utcDay(today);
    const records = (await readDay(day)).events;
    assert.equal(records.length, 1);
    assert.ok('country' in records[0] && records[0].country === 'US');
    let id = randomUUID();
    while (digest(id)[0] !== digest(body.id)[0]) id = randomUUID();
    assert.ok(await append({ id, at: today, signal: 'Link previews' }));
    await maintain(today + DAY);
    await maintain(today + DAY);
    assert.equal((await readWindow(day, utcDay(today + DAY))).events.length, 2);
    const archive = (await monthlyActivity(today))[0];
    assert.deepEqual(archive, { month: day.slice(0, 7), views: 1, bots: 1, days: 1, capped: false });
    await maintain(today + DAY * 32);
    assert.equal((await readDay(day)).events.length, 0);
    assert.equal((await monthlyActivity(today))[0].views, 1);
  } finally {
    await server.stop();
    process.env = env;
    rmSync(dir, { recursive: true, force: true });
  }
});

test('profile privacy, trusted network, time updates, date boundaries and filtered summaries', async () => {
  const cwd = process.cwd(), env = { ...process.env };
  const dir = mkdtempSync(join(tmpdir(), 'hb-visit-profiles-'));
  try {
    process.chdir(dir);
    Object.assign(process.env, { NETLIFY: '', AWS_LAMBDA_FUNCTION_NAME: '', HB_ANALYTICS: '1', HOMEBREWT_ORIGIN: 'https://homebrewt.com' });
    const { groupVisits, visitFilters } = await import('../server/lib/visit-report.ts');
    const start = Date.now() - 135000;
    const payload = {
      ...body, stats: { page: '/guides', seconds: 45 }, journey: JSON.stringify({ ...journey, since: start }),
      profile: { started: start, elapsed: 0, path: '/guides', referrer: 'https://test:secret@www.example.org/article?hidden=yes#foo',
        username: 'fake', ip: '192.0.2.1', city: 'fake', screen: '1024x768', timezone: 'Europe/Paris', language: 'fr-FR',
        source: 'newsletter', medium: 'email', campaign: 'welcome' },
    };
    const headers = new Headers({ 'content-type':'application/json', origin: 'https://homebrewt.com',
      cookie:'hb_metrics=v2', 'x-forwarded-for':'192.0.2.1', 'user-agent':'Mozilla/5.0 (X11; Linux x86_64) Firefox/120.2' });
    const network = { ip:'2001:db8::42', geo:{ country:{ code:'FR', name:'France' }, city:'Paris', subdivision:{ name:'Ile-de-France' } } };
    const send = () => collect(JSON.stringify(payload),headers,network);
    assert.equal(await send(),204);
    headers.set('cookie','hb_metrics=v3');
    for(const signal of ['dnt','sec-gpc']){
      headers.set(signal,'1');
      assert.equal(await send(),204);
      headers.delete(signal);
    }
    assert.equal((await readDay(utcDay(start))).events.length,0);
    for(const privatePath of ['/messages','/admin','/search?q=secret','/settings']){
      payload.profile.path = privatePath;
      assert.equal(await send(),400);
    }
    payload.profile.path = '/guides';
    await send();
    payload.profile.elapsed = 120000;
    await send();
    payload.profile.elapsed = 60000;
    await send();
    const { events } = await readDay(utcDay(start));
    assert.equal(events.length,1);
    const v = events[0];
    assert('session' in v && v.profile);
    assert.equal(v.profile.ended - v.profile.started,120000);
    assert.equal(v.profile.ip,network.ip);
    assert.equal(v.profile.username,'');
    assert.equal(v.profile.referrer,'https://www.example.org/article');
    assert.equal(v.profile.domain,'example.org');
    assert.equal(v.profile.browserVersion,'120.2');
    assert.doesNotMatch(JSON.stringify(v.profile),/fake|secret|hidden|192\.0\.2\.1/);
    const day = utcDay(start);
    const query = { from:day, to:day, country:'FR', device:'Desktop', referrer:'EXAMPLE' };
    const filters = visitFilters(query)!;
    const midnight = Date.parse(day);
    const earlier = { ...v, at:midnight-500, profile:{...v.profile, path:'/about', started:midnight-500, ended:midnight} };
    const report = groupVisits([v,earlier],filters,false);
    assert('rows' in report);
    assert.equal(report.total,1);
    assert.equal(report.rows[0].views,2);
    assert.equal(report.rows[0].landing,'/about');
    assert.equal(report.rows[0].exit,'/guides');
    assert.equal(report.average,v.profile.ended-earlier.at);
    for(const change of [{country:'US'},{device:'Tablet'},{referrer:'missing'},{from:utcDay(start-DAY),to:utcDay(start-DAY)}]){
      assert.equal(groupVisits([v],visitFilters({...query,...change})!,false).total,0);
    }
    for(const change of [{to:'2026-02-31'},{page:'-1'},{session:'invalid'},{from:utcDay(start-40*DAY)}]){
      assert.equal(visitFilters({...query,...change}),null);
    }
    const records=Array.from({length:51},(_,i)=>({...v,session:digest(String(i))}));
    const paged=groupVisits(records,{...filters,page:3},false);
    assert('rows' in paged && paged.rows.length===11 && paged.pages===3);
    const history=groupVisits(Array(51).fill(v),{...filters,page:2,session:v.session},false);
    assert(Array.isArray(history.pages) && history.pages.length===1);
    await maintain(start + DAY * 32);
    assert.equal((await readDay(day)).events.length,0);
    assert.doesNotMatch(readFileSync(join(dir,'data','analytics','daily',day),'utf8'),/Paris|2001:db8|example.org/);
  } finally {
    process.chdir(cwd);
    process.env=env;
    rmSync(dir,{recursive:true,force:true});
  }
});

test('edge crawler forwards trusted geo with a public path, no login cookie or raw query', async () => {
  const { default: observe } = await import('../netlify/edge-functions/analytics.ts');
  const original = globalThis.fetch;
  const messages: Request[] = [];
  const tasks: Promise<unknown>[] = [];
  try {
    Object.assign(globalThis,{Netlify:{env:{get:(key:string)=>key==='HB_ANALYTICS'?'1':'fixture-key'}}});
    globalThis.fetch=async(input,init)=>{
      messages.push(new Request(input,init));
      return new Response(null,{status:204});
    };
    for (const path of ['/admin','/messages','/start?utm_source=test&secret=ignored']) {
      observe(new Request('https://homebrewt.com'+path,{headers:{
        'netlify-agent-category':'crawler','user-agent':'Googlebot/2.1',cookie:'hb_session=secret',
        referer:'https://example.org/secret?session=bad',
      }}),{ip:'192.0.2.12',geo:{city:'Boston',country:{code:'US'}},waitUntil:job=>tasks.push(job)});
    }
    await Promise.all(tasks);
    assert.equal(messages.length,1);
    assert.equal(messages[0].headers.get('cookie'),null);
    assert.equal(messages[0].headers.get('x-hb-edge'),'fixture-key');
    const data=await messages[0].json();
    assert.equal(data.network.ip,'192.0.2.12');
    assert.equal(data.network.geo.city,'Boston');
    assert.equal(data.path,'/start');
    assert.equal(data.source,'test');
    assert.doesNotMatch(JSON.stringify(data),/secret|ignored/);
  } finally {
    globalThis.fetch=original;
    Reflect.deleteProperty(globalThis,'Netlify');
  }
});
