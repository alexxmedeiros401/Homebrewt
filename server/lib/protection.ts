import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { db, getSetting, IS_NETLIFY, queryOne, saveNetlifyDbIfDirty } from './db.ts';
import type { AuthedRequest } from './auth.ts';
import type { UserSummary } from '../../shared/types.ts';
export type Submission = Pick<AuthedRequest, 'body' | 'params'> & { user?: UserSummary };
import { newcomer } from '../../shared/media.ts';

const digest = (v: string) => createHash('sha256').update(v).digest('hex');
const client = (req: Request) =>
  IS_NETLIFY ? req.get('x-hb-client') || 'unknown' : req.socket.remoteAddress || 'local';
const codeDigest = (email: string, code: string) =>
  createHmac('sha256', process.env.HB_TURNSTILE_SECRET!)
    .update(email + ':' + code)
    .digest('hex');
export const mailReady = () => Boolean(process.env.HB_RESEND_KEY && process.env.HB_TURNSTILE_SECRET);
export const protectedSignup = () =>
  process.env.CONTEXT === 'production' || !!process.env.HB_TURNSTILE_KEY || mailReady();

export function limit(res: Response, name: string, who: string, max: number, seconds: number) {
  const now = Date.now(),
    scope = name + ':' + digest(who);
  db.prepare('DELETE FROM forum_limits WHERE expires<=?').run(now);
  const rule = queryOne<{ expires: number; hits: number }>('SELECT * FROM forum_limits WHERE scope=?', scope);
  if (rule && rule.hits >= max) {
    const wait = Math.ceil((rule.expires - now) / 1000);
    res
      .set('Retry-After', String(wait))
      .status(429)
      .json({ error: `Please wait ${wait} seconds before trying again.` });
    return false;
  }
  db.prepare(
    `INSERT INTO forum_limits(scope,expires,hits) VALUES(?,?,1)
    ON CONFLICT(scope) DO UPDATE SET hits=hits+1`,
  ).run(scope, now + seconds * 1000);
  return true;
}
export function ipLimit(req: Request, res: Response, name: string, max: number, seconds: number) {
  return limit(res, name, client(req), max, seconds);
}

async function verifyBot(req: Request) {
  const token = req.body?.turnstile;
  const secret = process.env.HB_TURNSTILE_SECRET;
  if (!secret || !process.env.HB_TURNSTILE_KEY || typeof token !== 'string' || !token || token.length > 2048)
    return false;
  const result = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret, response: token, remoteip: client(req) }),
    signal: AbortSignal.timeout(7000),
  });
  if (!result.ok) return false;
  const check = await result.json();
  return check.success === true && check.action === 'register' && check.hostname === 'homebrewt.com';
}

export async function sendCode(req: Request, res: Response) {
  if (getSetting('registration_open', 'true') !== 'true' || !mailReady()) {
    return res
      .status(403)
      .json({ error: 'Please use Google or Apple to join while email signup is unavailable.' });
  }
  const email = String(req.body?.email || '')
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
    return res.status(400).json({ error: 'Enter a valid email.' });
  if (!ipLimit(req, res, 'code-ip', 8, 3600)) return;
  try {
    if (!(await verifyBot(req))) return res.status(403).json({ error: 'Complete the security check again.' });
    if (!limit(res, 'code-email', email, 1, 60) || !limit(res, 'code-daily', email, 5, 86400)) return;
    const code = String(randomInt(100000, 1000000));
    db.prepare('DELETE FROM email_codes WHERE expires<=?').run(Date.now());
    db.prepare('INSERT OR REPLACE INTO email_codes(email,digest,expires) VALUES(?,?,?)').run(
      email,
      codeDigest(email, code),
      Date.now() + 600000,
    );
    if (IS_NETLIFY) await saveNetlifyDbIfDirty();
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.HB_RESEND_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Homebrewt <verify@homebrewt.com>',
        to: [email],
        subject: 'Your Homebrewt verification code',
        text: `Your Homebrewt verification code is ${code}. It expires in 10 minutes. If you did not request it, ignore this message.`,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!result.ok) throw new Error('Delivery failed');
    return res.json({ ok: true });
  } catch {
    return res
      .status(503)
      .json({ error: 'Email verification is unavailable. Try again in a minute or use Google or Apple.' });
  }
}

export function checkCode(req: Request, res: Response, email: string) {
  if (!protectedSignup()) return true;
  if (!mailReady()) {
    res.status(503).json({ error: 'Please join with Google or Apple until email verification is available.' });
    return false;
  }
  const entry = queryOne<{ digest: string }>(
    `SELECT digest FROM email_codes WHERE email=? AND expires>? AND attempts<5`,
    email,
    Date.now(),
  );
  if (
    !entry ||
    !timingSafeEqual(Buffer.from(entry.digest), Buffer.from(codeDigest(email, String(req.body?.code || ''))))
  ) {
    if (entry) db.prepare('UPDATE email_codes SET attempts=attempts+1 WHERE email=?').run(email);
    res.status(403).json({ error: 'Invalid or expired code. Request a new code if needed.' });
    return false;
  }
  db.prepare('DELETE FROM email_codes WHERE email=?').run(email);
  return true;
}

export function hasLink(text: string) {
  return /(?:https?:|www\.|(?:[\p{L}\d-]+\.)+(?:com|org|net|io|gg|co|app|dev|me|xyz|top|us|uk|ru|cn|ai|info|link|site|shop|online|biz|cc|tv|pro|ly|games|cloud)\b)/iu.test(
    text.normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g, ''),
  );
}

export function guardWrite(
  req: Submission,
  res: Response,
  kind: 'thread' | 'reply' | 'wall' | 'dm' | 'edit' | 'playtest',
  text: string,
  threadId?: number,
) {
  const u = req.user!;
  if (u.role_meta.isStaff) return true;
  const fresh = newcomer(u),
    key = String(u.id);
  if (kind === 'dm' && fresh && !threadId) {
    res
      .status(403)
      .json({ error: 'Starting a private conversation requires three posts and a day of membership.' });
    return false;
  }
  const normalized = text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u200b-\u200d\ufeff]+/g, ' ')
    .trim();
  if (!normalized || text.length > 50000 || JSON.stringify(req.body).length > 100000) {
    res.status(400).json({ error: 'Check the length of your post and attachments.' });
    return false;
  }
  const link = fresh && hasLink(JSON.stringify(req.body).replaceAll(/\/api\/media-file\/[a-f0-9-]+/g, ''));
  if (link && kind !== 'thread' && kind !== 'reply') {
    res.status(403).json({ error: 'New members can submit links in threads and replies for moderator review.' });
    return false;
  }
  if (!limit(res, 'duplicate-' + kind, key + ':' + digest(normalized), 1, 600)) return false;
  if (
    !limit(res, 'publish', key, 1, fresh ? 30 : 5) ||
    !limit(res, kind, key, fresh ? (kind === 'thread' ? 3 : 12) : 60, 3600)
  ) {
    db.prepare('DELETE FROM forum_limits WHERE scope=?').run(
      'duplicate-' + kind + ':' + digest(key + ':' + digest(normalized)),
    );
    return false;
  }
  if (link) {
    db.prepare('INSERT INTO held_posts(user_id,thread_id,payload) VALUES(?,?,?)').run(
      u.id,
      threadId ?? null,
      JSON.stringify(req.body),
    );
    res.status(202).json({ pending: true });
    return false;
  }
  return true;
}
