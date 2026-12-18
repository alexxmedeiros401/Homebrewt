import { Router, urlencoded, type Request, type Response } from 'express';
import { db, getSetting, queryOne } from '../lib/db.ts';
import { createSession, SESSION_COOKIE, sessionOptions, verifyPassword } from '../lib/auth.ts';
import { recordMember } from '../lib/analytics-members.ts';
import { authorization, providerConfig, seal, unseal, verifyCode, type Config } from '../lib/social.ts';

import { ipLimit } from '../lib/protection.ts';

const router = Router();
export const enabledProviders = () => ['google', 'apple'].filter(name => providerConfig(name));
const registrationOpen = () => getSetting('registration_open', 'true') === 'true';

function cookie(config: Config, purpose: 'flow' | 'pending') {
  const crossSite = purpose === 'flow' && config.provider === 'apple';
  const name = (config.secure ? '__Host-' : '') + 'hb_' + config.provider + '_' + purpose;
  return {
    name,
    options: {
      path: '/', secure: config.secure, httpOnly: true, maxAge: 600_000,
      sameSite: crossSite ? 'none' as const : 'lax' as const,
    },
  };
}

function destination(config: Config, value: unknown, status?: string) {
  const url = new URL(config.origin);
  if (typeof value === 'string' && value.length <= 1500 && value.startsWith('/') &&
      !value.startsWith('//') && !value.includes('\\') && URL.canParse(value, config.origin)) {
    const parsed = new URL(value, config.origin);
    if (parsed.origin === config.origin && !/^\/(?:api|\.netlify)(?:\/|$)/i.test(parsed.pathname)) {
      url.href = parsed.href;
    }
  }
  url.searchParams.delete('hbAuth');
  if (status) url.searchParams.set('hbAuth', status);
  return url;
}

function identity(config: Config, subject: string) {
  return queryOne<{ id: number; is_banned: number }>(
    'SELECT u.id, u.is_banned FROM user_identities i JOIN users u ON i.user_id=u.id WHERE i.provider=? AND i.subject=?',
    config.provider, subject,
  );
}

function signIn(config: Config, res: Response, id: number) {
  db.prepare("UPDATE users SET last_active_at=datetime('now') WHERE id=?").run(id);
  res.cookie(SESSION_COOKIE, createSession(id), { ...sessionOptions, secure: config.secure });
}

router.use((_req, res, next) => {
  res.set('Referrer-Policy', 'no-referrer');
  next();
});

router.get('/:provider/start', async (req, res) => {
  const config = providerConfig(req.params.provider);
  if (!config) return res.status(404).json({ error: 'Sign-in provider unavailable.' });
  const to = destination(config, req.query.returnTo);
  const { url, claims } = authorization(config, to.pathname + to.search + to.hash);
  const flow = cookie(config, 'flow');
  res.cookie(flow.name, await seal(config, 'flow', claims), flow.options);
  res.redirect(303, url);
});

async function callback(req: Request, res: Response) {
  const name = req.method === 'POST' ? 'apple' : 'google';
  const config = providerConfig(name);
  if (!config) return res.status(404).json({ error: 'Sign-in provider unavailable.' });
  const input = req.method === 'POST' ? req.body : req.query;
  const flowCookie = cookie(config, 'flow');
  const flow = await unseal(config, 'flow', req.cookies[flowCookie.name]);
  const finish = (status?: string) => res.redirect(303, destination(config, flow?.returnTo, status).href);
  if (!flow || typeof input?.state !== 'string' || input.state !== flow.state) return finish('expired');
  res.clearCookie(flowCookie.name, flowCookie.options);
  if (input.error) return finish(input.error === 'access_denied' || input.error === 'user_cancelled_authorize' ? 'cancelled' : 'failed');
  if (typeof input.code !== 'string' || !input.code) return finish('failed');

  try {
    const { subject, email } = await verifyCode(config, input.code, flow);
    const pending = cookie(config, 'pending');
    const member = identity(config, subject);
    if (member) {
      if (member.is_banned) return finish('suspended');
      res.clearCookie(pending.name, pending.options);
      signIn(config, res, member.id);
      return finish();
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return finish('email');
    // A matching address is not evidence of ownership of an existing forum account.
    const existing = queryOne<{ id: number; password_hash: string; is_banned: number }>(
      'SELECT id, password_hash, is_banned FROM users WHERE email=?', email,
    );
    if (existing?.is_banned) return finish('suspended');
    if (existing && !existing.password_hash) return finish('existing');
    if (!existing && !registrationOpen()) return finish('closed');
    const claims = { subject, email, owner: existing?.id ?? null };
    res.cookie(pending.name, await seal(config, 'pending', claims), pending.options);
    return finish(name);
  } catch {
    // Do not log authorization codes, tokens or raw identity claims.
    return finish('failed');
  }
}

router.get('/google/callback', callback);
router.post('/apple/callback', urlencoded({ extended: false, limit: '16kb' }), callback);

router.route('/:provider/finish').get(complete).post(complete);

async function complete(req: Request, res: Response) {
  const config = providerConfig(String(req.params.provider));
  if (!config) return res.status(404).json({ error: 'Sign-in provider unavailable.' });
  if (req.method === 'POST' && (req.get('origin') !== config.origin || !req.is('application/json'))) {
    return res.status(403).json({ error: 'Start sign-in from Homebrewt.' });
  }
  const pending = cookie(config, 'pending');
  const claims = await unseal(config, 'pending', req.cookies[pending.name]);
  if (!claims || typeof claims.subject !== 'string' || typeof claims.email !== 'string') {
    return res.status(401).json({ error: 'This sign-in has expired. Please try again.' });
  }
  const { email, owner, subject } = claims;
  const linking = typeof owner === 'number';
  if (req.method === 'GET') return res.json({ linking });
  if (!ipLimit(req,res,'social-finish',15,3600)) return;
  const username = String(req.body?.username || '').trim();
  if (identity(config, subject)) return res.status(409).json({ error: 'Already connected. Please sign in again.' });
  if (linking) {
    const member = queryOne<{ password_hash: string; is_banned: number }>(
      'SELECT password_hash, is_banned FROM users WHERE id=? AND email=?', owner, email,
    );
    if (!member || member.is_banned || !verifyPassword(String(req.body?.password || ''), member.password_hash)) {
      return res.status(403).json({ error: 'Could not confirm your account. Check your current password.' });
    }
    if (queryOne('SELECT 1 FROM user_identities WHERE provider=? AND user_id=?', config.provider, owner)) {
      return res.status(409).json({ error: 'This account already uses another sign-in from this provider.' });
    }
  } else {
    if (!registrationOpen()) return res.status(403).json({ error: 'Registration is closed.' });
    if (!/^[a-zA-Z0-9_-]{3,24}$/.test(username)) {
      return res.status(400).json({ error: 'Choose 3–24 letters, numbers, underscores or hyphens.' });
    }
    if (queryOne('SELECT 1 FROM users WHERE username=? OR email=?', username, email)) {
      return res.status(409).json({ error: 'This username or email is already in use.' });
    }
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    // An empty hash never passes verifyPassword. A provider-only account has no password.
    const id = linking ? owner : Number(db.prepare(
      "INSERT INTO users (username,email,password_hash,custom_title) VALUES (?,?,'','New Brewer')",
    ).run(username, email).lastInsertRowid);
    db.prepare('INSERT INTO user_identities (provider,subject,user_id) VALUES (?,?,?)').run(config.provider, subject, id);
    if (!linking) recordMember(req, id, config.provider);
    signIn(config, res, id);
    db.exec('COMMIT');
  } catch {
    db.exec('ROLLBACK');
    res.removeHeader('Set-Cookie');
    return res.status(409).json({ error: 'Could not finish signing in. Please try again.' });
  }
  res.clearCookie(pending.name, pending.options);
  res.json({ ok: true });
}

export default router;
