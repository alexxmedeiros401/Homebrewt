export const DAY = 86_400_000;
export const utcDay = (time: number) => new Date(time).toISOString().slice(0, 10);
export const isId = (id: unknown): id is string =>
  typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);

// One allowlist for the campaign builder, browser, collector and both attribution models.
export const campaignFields = [
  ['source', 'utm_source', 'Source', 'reddit'],
  ['medium', 'utm_medium', 'Medium', 'organic_social'],
  ['campaign', 'utm_campaign', 'Campaign', 'gamedev_launch'],
  ['campaignId', 'utm_id', 'Campaign ID', 'launch_01'],
  ['content', 'utm_content', 'Creative', 'demo_clip'],
  ['term', 'utm_term', 'Keyword label', 'game_tools'],
  ['platform', 'utm_source_platform', 'Source platform', 'meta_ads'],
  ['format', 'utm_creative_format', 'Creative format', 'video'],
  ['tactic', 'utm_marketing_tactic', 'Marketing tactic', 'prospecting'],
  ['adGroup', 'hb_adgroup', 'Ad group', 'developers'],
  ['ad', 'hb_ad', 'Ad ID', 'ad_12'],
  ['placement', 'hb_placement', 'Placement', 'profile_bio'],
  ['network', 'hb_network', 'Network', 'search'],
  ['match', 'hb_match', 'Match type', 'exact'],
  ['partner', 'hb_partner', 'Partner', 'indie_weekly'],
  ['variant', 'hb_variant', 'Experiment variant', 'hero_b'],
  ['cta', 'hb_cta', 'Call to action', 'join_forum'],
] as const;
export type CampaignField = typeof campaignFields[number][0];
const markers: Record<string,string> = {
  gclid: 'google', gbraid: 'google', wbraid: 'google', msclkid: 'bing', ttclid: 'tiktok',
  rdt_cid: 'reddit', twclid: 'x', li_fat_id: 'linkedin', fbclid: 'meta',
};
export type Touch = { source: string; medium: string; campaign: string; landing: string;
  referrer?: string; marker?: string; evidence?: 'Tagged' | 'Click marker' | 'Referrer' | 'Unknown';
} & Partial<Record<CampaignField, string>>;
export type Journey = { id: string; since: number; first: Touch; last: Touch };
export const tag = (value: unknown) =>
  typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,47}$/i.test(value) &&
  !isId(value.toLowerCase()) ? value.toLowerCase() : '';

export function campaignTag(key: CampaignField, value: unknown) {
  if (key === 'source' && typeof value === 'string' && value.length <= 48 && domain(value.toLowerCase())) return domain(value.toLowerCase());
  const text = tag(value);
  return text.length <= (['source','medium','campaign'].includes(key) ? 48 : 28) ? text : '';
}

function domain(value: unknown) {
  if (typeof value !== 'string' || value.length > 90 || !/^(?:[a-z0-9-]+\.)+[a-z]{2,18}$/.test(value)) return '';
  if (/(^|\.)(localhost|local|internal|homebrewt\.com|accounts\.google\.com|appleid\.apple\.com)$/.test(value)) return '';
  return value.replace(/^www\./, '');
}

// No member names, thread titles, private paths, arbitrary searches or fragments.
export function publicPage(path: string) {
  if (/^\/(boards|media|blueprints|tools|rules|guides|benchmarks|about|whats-new|start|members|upgrades)?$/.test(path)) return path;
  if (/^\/(tools(?:\/compare)?|blueprints|guides|benchmarks|rules|boards(?:\/category)?|explore)\/[a-z0-9-]{1,80}$/.test(path)) return path;
  if (/^\/(t|f)\/[a-z0-9_-]+$/i.test(path) && !/^\/f\/(jr-vip-lounge|pipeline-vault|mkt-)/.test(path)) {
    return path.startsWith('/t/') ? '/t/thread' : '/f/board';
  }
  return '';
}

export function cleanTouch(value: Partial<Touch> | undefined): Touch | undefined {
  if (!value || typeof value.landing !== 'string' || !publicPage(value.landing)) return;
  const source = tag(value.source) || domain(value.source);
  if (!source) return;
  const touch: Touch = { source, medium: tag(value.medium), campaign: tag(value.campaign), landing: publicPage(value.landing) };
  for (const [key] of campaignFields.slice(3)) {
    const field = campaignTag(key, value[key]);
    if (field) touch[key] = field;
  }
  if (domain(value.referrer)) touch.referrer = domain(value.referrer);
  if (typeof value.marker === 'string' && Object.hasOwn(markers, value.marker)) touch.marker = value.marker;
  if (value.evidence && ['Tagged','Click marker','Referrer','Unknown'].includes(value.evidence)) touch.evidence = value.evidence;
  return touch;
}

export function landingTouch(url: URL, referrer: string): Touch | undefined {
  let host = '';
  try {
    const ref = new URL(referrer);
    if (/^https?:$/.test(ref.protocol) && ref.hostname !== url.hostname) host = domain(ref.hostname);
  } catch { /* Absent or suppressed referrer. */ }
  const params = new URLSearchParams();
  for (const [k,v] of url.searchParams) params.append(k.toLowerCase(), v);
  const fields: Partial<Touch> = {};
  for (const [key, param] of campaignFields) {
    const values = params.getAll(param);
    if (values.length === 1) fields[key] = campaignTag(key, values[0]);
  }
  const marker = Object.keys(markers).find(k => Boolean(params.get(k)));
  const paid = marker && marker !== 'fbclid';
  const inferred = marker && markers[marker];
  return cleanTouch({
    ...fields, marker, referrer: host, landing: url.pathname,
    source: fields.source || (paid && inferred) || host || inferred || 'direct',
    medium: fields.medium || (paid ? 'paid' : ''),
    evidence: fields.source ? 'Tagged' : paid ? 'Click marker' : host ? 'Referrer' : marker ? 'Click marker' : 'Unknown',
  });
}

export function channel({ source, medium, marker }: Touch) {
  if (/^(paid([_-](social|search|video|display))?|cpc|ppc|cpa|cpv|display|cpm|retargeting|paidsocial)$/.test(medium)) return 'Paid';
  if (/^(email|newsletter|e-mail)$/.test(medium)) return 'Email';
  if (/^(affiliate|partner|sponsorship)$/.test(medium)) return 'Partners';
  if (/^(sms|push|notification|qr|offline)$/.test(medium)) return 'Direct outreach';
  if (source === 'direct') return 'Direct / unknown';
  if (/(^|\.)(chatgpt|perplexity|claude|copilot|gemini|chat\.openai|grok|deepseek|poe|mistral)(\.com|\.ai|\.google\.com|\.microsoft\.com)?$/.test(source)) return 'AI referrals';
  if (/^(mail|outlook)\.(google|yahoo|live|office|office365)\.com$/.test(source)) return 'Email';
  if (/^(?:www\.|search\.|m\.)?(google|bing|duckduckgo|yahoo|brave|ecosia|yandex|baidu|startpage)(?:\.(?:com|org|net|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2}))?$/.test(source)) return 'Organic search';
  if (/(^|\.)(the)?homebrew[_-]?arcade(\.com|\.app)?$/.test(source)) return 'Homebrew Arcade';
  if (/(^|\.)(youtube|youtu\.be|vimeo|twitch\.tv)(\.com)?$/.test(source)) return 'Video';
  if (/(^|\.)(discord|reddit|redd\.it|github|itch|stackoverflow|steamcommunity|news\.ycombinator)(\.com|\.io|\.gg)?$/.test(source)) return 'Communities';
  if (/(^|\.)(facebook|instagram|linkedin|twitter|x|tiktok|threads|t\.co|pinterest|bsky\.app|snapchat|whatsapp|t\.me)(\.net|\.com)?$/.test(source) || medium.includes('social') || marker === 'fbclid') return 'Social';
  return 'Referral';
}

export function campaignUrl(path: string, values: Partial<Record<CampaignField,string>>) {
  if (!publicPage(path) || !values.source || !values.medium || !values.campaign) return '';
  const params = new URLSearchParams();
  for (const [key, name] of campaignFields) {
    if (!values[key]) continue;
    const value = campaignTag(key, values[key]);
    if (!value) return '';
    params.set(name, value);
  }
  return 'https://homebrewt.com' + path + '?' + params;
}

export function parseJourney(raw: unknown, now: number): Journey | undefined {
  if (typeof raw !== 'string' || raw.length > 2500) return;
  try {
    const data = JSON.parse(raw);
    const first = cleanTouch(data.first);
    const last = cleanTouch(data.last);
    if (isId(data.id) && Number.isSafeInteger(data.since) && data.since <= now + 60000 &&
        now - data.since < DAY * 30 && first && last) return { id: data.id, since: data.since, first, last };
  } catch { /* Discard expired or malformed attribution. */ }
}

export function nextJourney(old: Journey | undefined, touch: Touch, now: number, id: string): Journey {
  if (!old || now - old.since >= DAY * 30) return { id, since: now, first: touch, last: touch };
  return touch.source === 'direct' ? old : { ...old, last: touch };
}

export type Metrics = {
  visitors: number; acquired: number; sessions: number; views: number; signups: number; converted: number;
  engaged: number; join: number; submitted: number; reacted: number; uploaded: number; voted: number;
  posted: number; started: number; replied: number; day7: number; eligible7: number; day30: number; eligible30: number;
};
export const breakdownLabels = {
  channel: 'Channel', ...Object.fromEntries(campaignFields.map(([field,,label]) => [field, label])) as Record<CampaignField,string>,
  combination: 'Source / medium / campaign', evidence: 'Attribution evidence', referrer: 'Referrer domain',
  marker: 'Click marker', landing: 'Landing page', country: 'Country', device: 'Device',
  browser: 'Browser family', os: 'Operating system', language: 'Language', screen: 'Viewport',
  navigation: 'Navigation', hour: 'Hour (UTC)', weekday: 'Weekday (UTC)', delay: 'Time to signup',
};
export type Breakdown = keyof typeof breakdownLabels;
export type PageStats = {
  page: string; seconds: number; depth: number; clicks: number; outbound: number;
  join: boolean; submitted: boolean; google: boolean; apple: boolean; error: boolean;
  language: string; screen: string; navigation: string; ttfb?: number; fcp?: number;
};
export type PageRow = { name: string; views: number; seconds: number; engaged: number; deep: number;
  clicks: number; outbound: number; joins: number; submissions: number; google: number; apple: number;
  errors: number; ttfb: number | null; fcp: number | null; };
export type AnalyticsReport = {
  history: Array<{ month: string; days: number; views: number; bots: number; capped: boolean;
    signups: number; eligible7: number; eligible30: number; day7: number; day30: number }>;
  enabled: boolean; edge: boolean; from: string; to: string; total: Metrics;
  rows: Record<Breakdown, Array<Metrics & { name: string }>>;
  pages: PageRow[]; truncated: Breakdown[]; bots: Record<string,number>;
  methods: Record<string, number>; signals: Record<string, number>;
  trend: Array<{ day: string; views: number; signups: number; bots: number }>;
  missing: number; capped: boolean; todayEvents: number; dailyLimit: number;
};
