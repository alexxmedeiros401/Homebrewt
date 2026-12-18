import crypto from 'node:crypto';
import { markReturn } from './analytics-members.ts';
import type { Request, Response, NextFunction } from 'express';
import { db, queryOne, safeJsonParse } from './db.ts';
import { computeJrVipEligibility, computeRank, getRoleMeta } from './ranks.ts';
import type { UserRole, UserSummary } from '../../shared/types.ts';

import { publicSignature } from './visibility.ts';
export const SESSION_COOKIE = 'hb_session';
export const sessionOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NODE_ENV === 'production'),
  path: '/',
  maxAge: 1000 * 60 * 60 * 24 * 30,
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function createSession(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    token,
    userId,
    expiresAt,
  );
  return token;
}

export function serializeUser(row: Record<string, any>, includeEligibility = false): UserSummary {
  const role = (row.role || 'member') as UserRole;
  const postCount = Number(row.post_count || 0);
  const reactionScore = Number(row.reaction_score || 0);
  const lastActiveMs = row.last_active_at ? new Date(row.last_active_at + (row.last_active_at.includes('T') ? '' : 'Z')).getTime() : 0;
  const isOnline = Date.now() - lastActiveMs < 1000 * 60 * 20;

  const summary: UserSummary = {
    id: Number(row.id),
    username: String(row.username),
    role,
    custom_title: row.custom_title ?? null,
    avatar_url: row.avatar_url ?? null,
    bio: row.bio ?? null,
    signature: publicSignature(row.signature ?? null),
    location: row.location ?? null,
    website: row.website ?? null,
    github_url: row.github_url ?? null,
    itch_url: row.itch_url ?? null,
    steam_url: row.steam_url ?? null,
    engine_tags: safeJsonParse<string[]>(row.engine_tags, []),
    ai_stack_tags: safeJsonParse<string[]>(row.ai_stack_tags, []),
    post_count: postCount,
    thread_count: Number(row.thread_count || 0),
    reaction_score: reactionScore,
    reputation_score: Number(row.reputation_score || 0),
    trophy_points: Number(row.trophy_points || 0),
    solutions_count: Number(row.solutions_count || 0),
    media_count: Number(row.media_count || 0),
    warnings_count: Number(row.warnings_count || 0),
    is_banned: Boolean(row.is_banned),
    is_verified_dev: Boolean(row.is_verified_dev),
    created_at: String(row.created_at),
    last_active_at: String(row.last_active_at),
    is_online: isOnline,
    rank: computeRank(postCount, reactionScore),
    role_meta: getRoleMeta(role),
  };

  if (includeEligibility) {
    summary.jr_vip_eligibility = computeJrVipEligibility({
      role,
      post_count: postCount,
      reaction_score: reactionScore,
      warnings_count: Number(row.warnings_count || 0),
      created_at: String(row.created_at),
    });
  }

  return summary;
}

export interface AuthedRequest extends Request {
  user?: UserSummary & {
    email: string;
    show_signatures: boolean;
    density_mode: string;
  };
}

export function attachAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = req.cookies?.[SESSION_COOKIE] || (req.headers['x-session-token'] as string | undefined);
  if (!token) {
    next();
    return;
  }

  const row = queryOne<Record<string, any>>(
    `SELECT u.*
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND datetime(s.expires_at) > datetime('now')`,
    token,
  );

  if (row && !row.is_banned) {
    if (req.path !== '/api/admin/analytics') {
      // Parallel page loads share one snapshot. Avoid a competing write on every read.
      if (Date.now() - Date.parse(String(row.last_active_at) + 'Z') >= 60_000) {
        db.prepare("UPDATE users SET last_active_at = datetime('now') WHERE id = ?").run(row.id);
      }
      markReturn(req, Number(row.id), String(row.created_at));
    }
    req.user = {
      ...serializeUser(row, true),
      email: String(row.email),
      show_signatures: Boolean(row.show_signatures),
      density_mode: String(row.density_mode || 'comfortable'),
    };
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required. Please log in or create an account.' });
    return;
  }
  if (req.user.is_banned) {
    res.status(403).json({ error: 'Account is suspended.' });
    return;
  }
  next();
}

export function requireStaff(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || !req.user.role_meta.isStaff) {
    res.status(403).json({ error: 'Moderator or Administrator privileges required.' });
    return;
  }
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

export function awardEligibleTrophies(userId: number): void {
  const user = queryOne<Record<string, any>>('SELECT * FROM users WHERE id = ?', userId);
  if (!user) return;
  const trophies = db.prepare('SELECT * FROM trophies').all() as Record<string, any>[];
  let gainedPoints = 0;

  for (const t of trophies) {
    const existing = queryOne(
      'SELECT 1 FROM user_trophies WHERE user_id = ? AND trophy_id = ?',
      userId,
      t.id,
    );
    if (existing) continue;

    let unlocked = false;
    switch (t.criteria_type) {
      case 'posts':
        unlocked = Number(user.post_count) >= Number(t.criteria_value);
        break;
      case 'threads':
        unlocked = Number(user.thread_count) >= Number(t.criteria_value);
        break;
      case 'reactions':
        unlocked = Number(user.reaction_score) >= Number(t.criteria_value);
        break;
      case 'media':
        unlocked = Number(user.media_count) >= Number(t.criteria_value);
        break;
      case 'solutions':
        unlocked = Number(user.solutions_count) >= Number(t.criteria_value);
        break;
      case 'reputation':
        unlocked = Number(user.reputation_score) >= Number(t.criteria_value);
        break;
      case 'role_vip':
        unlocked = ['jr_vip', 'exec_vip', 'moderator', 'admin'].includes(String(user.role));
        break;
    }

    if (unlocked) {
      db.prepare('INSERT OR IGNORE INTO user_trophies (user_id, trophy_id) VALUES (?, ?)').run(
        userId,
        t.id,
      );
      gainedPoints += Number(t.points || 0);
      db.prepare(
        `INSERT INTO notifications (user_id, actor_id, type, title, message, link)
         VALUES (?, NULL, 'trophy', ?, ?, ?)`,
      ).run(
        userId,
        `Trophy Unlocked: ${t.name}`,
        `+${t.points} trophy points — ${t.description}`,
        `/u/${user.username}`,
      );
    }
  }

  if (gainedPoints > 0) {
    db.prepare('UPDATE users SET trophy_points = trophy_points + ? WHERE id = ?').run(
      gainedPoints,
      userId,
    );
  }
}

export function createNotification(params: {
  userId: number;
  actorId?: number | null;
  type: string;
  title: string;
  message: string;
  link: string;
}): void {
  if (params.actorId && params.actorId === params.userId) return;
  db.prepare(
    `INSERT INTO notifications (user_id, actor_id, type, title, message, link)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    params.userId,
    params.actorId ?? null,
    params.type,
    params.title,
    params.message,
    params.link,
  );
}
