import { publicNotice } from '../lib/visibility.ts';
import { MARKETPLACE_RELEASED } from '../../shared/marketplace.ts';
import { Router } from 'express';
import { db, IS_NETLIFY, getSetting, isMarketplaceLive, queryOne } from '../lib/db.ts';
import {
  type AuthedRequest,
  SESSION_COOKIE,
  sessionOptions as COOKIE_OPTS,
  awardEligibleTrophies,
  createSession,
  hashPassword,
  requireAuth,
  serializeUser,
  verifyPassword,
} from '../lib/auth.ts';
import { ACTIVITY_RANKS, ROLE_META_MAP } from '../lib/ranks.ts';
import socialRoutes, { enabledProviders } from './social.ts';
import { isTranslationConfigured, translationModel } from '../lib/translate.ts';
import { recordMember } from '../lib/analytics-members.ts';
import { enabled } from '../lib/analytics-store.ts';
import { avatarPng, changeAvatar } from '../lib/avatar.ts';

import { checkCode, hasLink, ipLimit, limit, mailReady, protectedSignup, sendCode } from '../lib/protection.ts';
import { r2Enabled } from '../lib/media.ts';
import { newcomer } from '../../shared/media.ts';

const router = Router();

router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
router.use('/social', socialRoutes);

router.get('/me', (req: AuthedRequest, res) => {
  let unreadNotifications = 0;
  let unreadMessages = 0;

  if (req.user) {
    const nRow = queryOne<{ c: number }>(
      `SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0 ${MARKETPLACE_RELEASED ? '' : "AND type <> 'marketplace'"}`,
      req.user.id,
    );
    unreadNotifications = Number(nRow?.c || 0);

    const mRow = queryOne<{ c: number }>(
      `SELECT COUNT(*) as c
       FROM conversation_participants cp
       JOIN conversations c ON c.id = cp.conversation_id
       WHERE cp.user_id = ?
         AND (cp.last_read_at IS NULL OR c.last_message_at > cp.last_read_at)`,
      req.user.id,
    );
    unreadMessages = Number(mRow?.c || 0);
  }

  res.json({
    user: req.user ?? null,
    unread_notifications: unreadNotifications,
    unread_messages: unreadMessages,
    site: {
      name: getSetting('site_name', 'Homebrewt.com'),
      tagline: getSetting('site_tagline', 'AI Game Dev & Vibe Coding Games Community'),
      global_notice: publicNotice(getSetting('global_notice', '')),
      marketplace_live: isMarketplaceLive(),
      registration_open: getSetting('registration_open', 'true') === 'true',
      social_providers: enabledProviders(),
      turnstile_key: process.env.HB_TURNSTILE_KEY || null,
      email_signup: !protectedSignup() || (mailReady() && !!process.env.HB_TURNSTILE_KEY),
      direct_media: r2Enabled(),
      analytics_enabled: enabled(),
      translation_enabled: isTranslationConfigured(),
      translation_model: translationModel(),
    },
    ranks: ACTIVITY_RANKS,
    roles: ROLE_META_MAP,
  });
});

router.post('/verification-code', sendCode);
router.post('/register', (req, res) => {
  if (!ipLimit(req, res, 'register', 12, 3600)) return;
  if (getSetting('registration_open', 'true') !== 'true') {
    res.status(403).json({ error: 'Registrations are currently closed.' });
    return;
  }

  const username = String(req.body?.username || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const engineTags = Array.isArray(req.body?.engine_tags) ? req.body.engine_tags.slice(0, 6) : [];
  const aiStackTags = Array.isArray(req.body?.ai_stack_tags) ? req.body.ai_stack_tags.slice(0, 8) : [];
  if ([...engineTags, ...aiStackTags].some(tag => typeof tag !== 'string' || tag.length > 64 || hasLink(tag))) {
    return res.status(400).json({ error: 'Use short names without links for engine and AI tags.' });
  }

  if (!/^[a-zA-Z0-9_-]{3,24}$/.test(username)) {
    res.status(400).json({ error: 'Username must be 3–24 letters, numbers, underscores, or hyphens.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }

  const existing = queryOne('SELECT id FROM users WHERE username = ? OR email = ?', username, email);
  if (existing) {
    res.status(409).json({ error: 'Username or email is already taken.' });
    return;
  }

  if (!checkCode(req,res,email)) return;
  const result = db
    .prepare(
      `INSERT INTO users (username, email, password_hash, engine_tags, ai_stack_tags, custom_title)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(username, email, hashPassword(password), JSON.stringify(engineTags), JSON.stringify(aiStackTags), 'New Brewer');

  const userId = Number(result.lastInsertRowid);
  recordMember(req, userId, 'password');
  const token = createSession(userId);
  const userRow = queryOne<Record<string, any>>('SELECT * FROM users WHERE id = ?', userId)!;

  res.cookie(SESSION_COOKIE, token, COOKIE_OPTS);
  res.status(201).json({
    user: {
      ...serializeUser(userRow, true),
      email: userRow.email,
      show_signatures: Boolean(userRow.show_signatures),
      density_mode: userRow.density_mode,
    },
  });
});

router.post('/login', (req, res) => {
  const identifier = String(req.body?.identifier || req.body?.username || '').trim();
  if (!ipLimit(req,res,'login',30,900)) return;
  const password = String(req.body?.password || '');

  const userRow = queryOne<Record<string, any>>(
    'SELECT * FROM users WHERE username = ? OR email = ?',
    identifier,
    identifier.toLowerCase(),
  );

  if (!userRow || !verifyPassword(password, String(userRow.password_hash))) {
    res.status(401).json({ error: 'Invalid username/email or password.' });
    return;
  }
  if (userRow.is_banned) {
    res.status(403).json({ error: `Account suspended: ${userRow.ban_reason || 'Violation of forum rules.'}` });
    return;
  }

  db.prepare("UPDATE users SET last_active_at = datetime('now') WHERE id = ?").run(userRow.id);
  const token = createSession(Number(userRow.id));
  res.cookie(SESSION_COOKIE, token, COOKIE_OPTS);
  res.json({
    user: {
      ...serializeUser(userRow, true),
      email: userRow.email,
      show_signatures: Boolean(userRow.show_signatures),
      density_mode: userRow.density_mode,
    },
  });
});

router.post('/demo-login', (req, res) => {
  if (IS_NETLIFY || process.env.NODE_ENV === 'production') {
    res.status(404).json({ error: 'Not found.' });
    return;
  }
  const preset = String(req.body?.username || 'FounderAlex');
  const allowed = ['FounderAlex', 'ShaderWarden', 'NeuralForge', 'VoxelAlchemist', 'FreshBrewer'];
  if (!allowed.includes(preset)) {
    res.status(400).json({ error: 'Invalid demo preset.' });
    return;
  }
  const userRow = queryOne<Record<string, any>>('SELECT * FROM users WHERE username = ?', preset);
  if (!userRow) {
    res.status(404).json({ error: 'Demo user not found.' });
    return;
  }
  db.prepare("UPDATE users SET last_active_at = datetime('now') WHERE id = ?").run(userRow.id);
  const token = createSession(Number(userRow.id));
  res.cookie(SESSION_COOKIE, token, COOKIE_OPTS);
  res.json({
    user: {
      ...serializeUser(userRow, true),
      email: userRow.email,
      show_signatures: Boolean(userRow.show_signatures),
      density_mode: userRow.density_mode,
    },
  });
});

router.post('/logout', (req, res) => {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ ok: true });
});

router.patch('/avatar', requireAuth, async (req: AuthedRequest, res) => {
  if (!limit(res,'avatar',String(req.user!.id),12,3600)) return;
  const pixels = req.body?.pixels;
  const png = avatarPng(pixels);
  if (pixels !== null && !png) {
    res.status(400).json({ error: 'Invalid profile picture. Choose another image.' });
    return;
  }
  const { id, avatar_url } = req.user!;
  res.json({ avatar_url: await changeAvatar(id, avatar_url, png) });
});

router.patch('/preferences', requireAuth, (req: AuthedRequest, res) => {
  const u = req.user!;
  if (newcomer(u) && hasLink(JSON.stringify(req.body || {}))) return res.status(403).json({error:'Profile links unlock after three posts and a day of membership.'});
  const bio = typeof req.body?.bio === 'string' ? req.body.bio.slice(0, 500) : u.bio;
  const location = typeof req.body?.location === 'string' ? req.body.location.slice(0, 80) : u.location;
  const website = typeof req.body?.website === 'string' ? req.body.website.slice(0, 160) : u.website;
  const githubUrl = typeof req.body?.github_url === 'string' ? req.body.github_url.slice(0, 160) : u.github_url;
  const itchUrl = typeof req.body?.itch_url === 'string' ? req.body.itch_url.slice(0, 160) : u.itch_url;
  const steamUrl = typeof req.body?.steam_url === 'string' ? req.body.steam_url.slice(0, 160) : u.steam_url;
  const engineTags = Array.isArray(req.body?.engine_tags)
    ? req.body.engine_tags.map(String).slice(0, 8)
    : u.engine_tags;
  const aiStackTags = Array.isArray(req.body?.ai_stack_tags)
    ? req.body.ai_stack_tags.map(String).slice(0, 12)
    : u.ai_stack_tags;

  const customTitle =
    u.role_meta.canUseSignature && typeof req.body?.custom_title === 'string'
      ? req.body.custom_title.slice(0, 64)
      : u.custom_title;

  const signature =
    u.role_meta.canUseSignature && typeof req.body?.signature === 'string'
      ? req.body.signature.slice(0, 280)
      : u.signature;

  const showSignatures =
    typeof req.body?.show_signatures === 'boolean' ? (req.body.show_signatures ? 1 : 0) : u.show_signatures ? 1 : 0;
  const densityMode = req.body?.density_mode === 'compact' ? 'compact' : 'comfortable';

  db.prepare(
    `UPDATE users
     SET bio = ?, location = ?, website = ?, github_url = ?, itch_url = ?, steam_url = ?,
         engine_tags = ?, ai_stack_tags = ?, custom_title = ?, signature = ?,
         show_signatures = ?, density_mode = ?
     WHERE id = ?`,
  ).run(
    bio,
    location,
    website,
    githubUrl,
    itchUrl,
    steamUrl,
    JSON.stringify(engineTags),
    JSON.stringify(aiStackTags),
    customTitle,
    signature,
    showSignatures,
    densityMode,
    u.id,
  );

  const updated = queryOne<Record<string, any>>('SELECT * FROM users WHERE id = ?', u.id)!;
  res.json({
    user: {
      ...serializeUser(updated, true),
      email: updated.email,
      show_signatures: Boolean(updated.show_signatures),
      density_mode: updated.density_mode,
    },
  });
});

router.post('/upgrade-jrvip', requireAuth, (req: AuthedRequest, res) => {
  const u = req.user!;
  if (['jr_vip', 'exec_vip', 'moderator', 'admin'].includes(u.role)) {
    res.status(400).json({ error: 'You already hold Jr. VIP or higher membership.' });
    return;
  }
  const elig = u.jr_vip_eligibility;
  if (!elig || !elig.eligible) {
    res.status(403).json({
      error: `Not yet eligible for Jr. VIP. Requires ${elig?.postsRequired ?? 100} posts, ${elig?.reactionsRequired ?? 25} reactions, ${elig?.daysRequired ?? 60} account days, and 0 warnings.`,
      eligibility: elig,
    });
    return;
  }
  db.prepare("UPDATE users SET role = 'jr_vip' WHERE id = ?").run(u.id);
  awardEligibleTrophies(u.id);
  const updated = queryOne<Record<string, any>>('SELECT * FROM users WHERE id = ?', u.id)!;
  res.json({
    message: 'Welcome to Jr. VIP! Signature links, larger uploads, Thread Bump, and Jr. VIP Lounge are now unlocked.',
    user: {
      ...serializeUser(updated, true),
      email: updated.email,
      show_signatures: Boolean(updated.show_signatures),
      density_mode: updated.density_mode,
    },
  });
});

export default router;
