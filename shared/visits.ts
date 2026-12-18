// Public route labels only. The browser confirms access to boards and threads before tracking.
import { publicPage } from './analytics.ts';

export function visitPath(path: unknown) {
  if (typeof path !== 'string' || path.length > 200 || !publicPage(path)) return '';
  return path;
}

export function cleanReferrer(value: unknown) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol) || url.hostname.length > 160 ||
        /(^|\.)(homebrewt\.com|accounts\.google\.com|appleid\.apple\.com|localhost|local|internal)$/.test(url.hostname)) return '';
    // Strip userinfo, query parameters, fragments and token-like paths before transmission.
    const path = /^\/[a-z0-9_./~%-]{0,200}$/i.test(url.pathname) &&
      !/(?:token|reset|oauth|auth|invite|password|[a-z0-9_-]{40})/i.test(url.pathname) ? url.pathname : '/';
    return url.origin + path;
  } catch { return ''; }
}

export type VisitProfile = {
  ip: string; city: string; region: string; country: string; countryName: string;
  device: string; os: string; osVersion: string; browser: string; browserVersion: string;
  agent: string; language: string; timezone: string; screen: string; username: string;
  referrer: string; domain: string; source: string; medium: string; campaign: string;
  path: string; started: number; ended: number; returning: boolean;
};
export type VisitRow = {
  session: string; start: number; end: number; views: number; landing: string; exit: string;
  bot: string; profile?: VisitProfile;
};
export type VisitResults = {
  rows: VisitRow[]; total: number; page: number; pages: number;
  countries: [string,number][]; referrers: [string,number][]; devices: [string,number][];
  average: number | null; capped: boolean;
};
export type VisitHistory = { pages: VisitProfile[]; total: number };
