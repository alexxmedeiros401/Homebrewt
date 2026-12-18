import type { Request } from 'express';
import { db } from './db.ts';
import { digest, enabled } from './analytics-store.ts';
import { parseJourney } from '../../shared/analytics.ts';

// Persist alongside the new user. Only saved rows joined to actual accounts enter the report.
export function recordMember(req: Request, id: number, method: string) {
  if (!enabled()) return;
  try {
    const journey = !['v2', 'v3'].includes(req.cookies?.hb_metrics) || req.get('sec-gpc') === '1' || req.get('dnt') === '1'
      ? undefined : parseJourney(req.cookies?.hb_acquisition, Date.now());
    db.prepare('INSERT OR IGNORE INTO member_acquisition (user_id,method,visitor,first_touch,last_touch) VALUES (?,?,?,?,?)')
      .run(id, method, journey ? digest(journey.id) : null,
        journey ? JSON.stringify(journey.first) : null, journey ? JSON.stringify(journey.last) : null);
    expireLinks();
  } catch { console.warn('[Analytics] Registration attribution unavailable'); }
}

export function expireLinks() {
  db.prepare("UPDATE member_acquisition SET visitor=NULL WHERE visitor IS NOT NULL AND user_id IN (SELECT id FROM users WHERE created_at < datetime('now','-31 days'))").run();
}

// Count a real forum action on the target UTC day, never the periodic /auth/me poll.
export function markReturn(req: Request, id: number, created: string) {
  if (!enabled() || !['v2', 'v3'].includes(req.cookies?.hb_metrics) || req.get('sec-gpc') === '1' || req.get('dnt') === '1' ||
      !/^\/api\/(discussions|forums|threads|home|posts)(\/|$)/.test(req.path)) return;
  const day = Math.floor(Date.now() / 86400000) - Math.floor(Date.parse(created.slice(0, 10)) / 86400000);
  if (day !== 7 && day !== 30) return;
  try {
    db.prepare('UPDATE member_acquisition SET returned' + day + '=1 WHERE user_id=? AND first_touch IS NOT NULL AND returned' + day + '=0').run(id);
  } catch { console.warn('[Analytics] Return metric unavailable'); }
}
