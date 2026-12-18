import { publicNotice, publicDescription, visibleForums, visibleCategories } from '../lib/visibility.ts';
import { MARKETPLACE_RELEASED } from '../../shared/marketplace.ts';
import { Router } from 'express';
import { db, getSetting, isMarketplaceLive, queryAll, queryOne, setSetting, slugify } from '../lib/db.ts';
import {
  type AuthedRequest,
  awardEligibleTrophies,
  createNotification,
  requireAdmin,
  requireStaff,
  serializeUser,
} from '../lib/auth.ts';
import type { UserRole } from '../../shared/types.ts';
import { visitFilters, visitReport } from '../lib/visit-report.ts';
import { report } from '../lib/analytics-report.ts';

const router = Router();

router.get('/analytics/visits', requireAdmin, async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const filters = visitFilters(req.query);
  if (!filters) return res.status(400).json({ error: 'Choose valid dates within the last 31 days.' });
  try {
    res.json(await visitReport(filters));
  } catch {
    res.status(503).json({ error: 'Visit history is temporarily unavailable.' });
  }
});

router.get('/analytics', requireAdmin, async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const days = Number(req.query.days || 30);
  const model = req.query.model || 'first';
  if (![1, 7, 30, 31].includes(days) || (model !== 'last' && model !== 'first')) {
    return res.status(400).json({ error: 'Invalid reporting window or attribution model.' });
  }
  try {
    res.json(await report(days, model));
  } catch {
    res.status(503).json({ error: 'Analytics storage is temporarily unavailable.' });
  }
});

router.get('/overview', requireStaff, (req: AuthedRequest, res) => {
  const stats = {
    users: Number((queryOne<{ c: number }>('SELECT COUNT(*) as c FROM users') || { c: 0 }).c),
    threads: Number((queryOne<{ c: number }>('SELECT COUNT(*) as c FROM threads') || { c: 0 }).c),
    posts: Number((queryOne<{ c: number }>('SELECT COUNT(*) as c FROM posts') || { c: 0 }).c),
    media: Number((queryOne<{ c: number }>('SELECT COUNT(*) as c FROM media_items') || { c: 0 }).c),
    blueprints: Number((queryOne<{ c: number }>('SELECT COUNT(*) as c FROM prompt_blueprints') || { c: 0 }).c),
    open_reports: Number(
      (queryOne<{ c: number }>("SELECT COUNT(*) as c FROM reports WHERE status = 'open'") || { c: 0 }).c,
    ),
    ...(MARKETPLACE_RELEASED ? {
      staged_listings: Number(queryOne<{ c: number }>('SELECT COUNT(*) as c FROM marketplace_listings')?.c ?? 0),
      waitlist_count: Number(queryOne<{ c: number }>('SELECT COUNT(*) as c FROM marketplace_waitlist')?.c ?? 0),
    } : {}),
  };

  const settings = {
    site_name: getSetting('site_name', 'Homebrewt.com'),
    global_notice: publicNotice(getSetting('global_notice', '')),
    marketplace_live: isMarketplaceLive(),
    registration_open: getSetting('registration_open', 'true') === 'true',
  };

  const reports = queryAll(
    `SELECT r.*, ru.username as reporter_username,
            p.content as post_excerpt, p.post_number, t.title as thread_title, t.slug as thread_slug
     FROM reports r
     JOIN users ru ON ru.id = r.reporter_id
     LEFT JOIN posts p ON r.target_type = 'post' AND p.id = r.target_id
     LEFT JOIN threads t ON t.id = p.thread_id
     ORDER BY CASE WHEN r.status = 'open' THEN 0 ELSE 1 END, r.created_at DESC
     LIMIT 30`,
  );

  const listings = !MARKETPLACE_RELEASED ? [] : queryAll(
    `SELECT ml.*, u.username as seller_username, u.role as seller_role
     FROM marketplace_listings ml
     JOIN users u ON u.id = ml.seller_id
     ORDER BY CASE WHEN ml.status = 'pending_review' THEN 0 ELSE 1 END, ml.created_at DESC`,
  );

  const waitlist = !MARKETPLACE_RELEASED ? [] : queryAll(
    `SELECT mw.*, u.username, u.role, u.post_count
     FROM marketplace_waitlist mw
     LEFT JOIN users u ON u.id = mw.user_id
     ORDER BY mw.created_at DESC`,
  );

  const users = queryAll<Record<string, any>>('SELECT * FROM users ORDER BY post_count DESC LIMIT 50').map((u) =>
    serializeUser(u, true),
  );

  const categories = queryAll(`SELECT * FROM ${visibleCategories} ORDER BY sort_order ASC`);
  const forums = queryAll(`SELECT * FROM ${visibleForums} ORDER BY category_id ASC, sort_order ASC`);

  res.json({
    stats,
    settings,
    reports,
    held: queryAll(`SELECT h.*,u.username FROM held_posts h JOIN users u ON u.id=h.user_id ORDER BY h.id LIMIT 50`),
    listings,
    waitlist,
    users,
    categories,
    forums: forums.map(f => ({ ...f, description: publicDescription(String(f.description)) })),
    is_admin: req.user!.role === 'admin',
  });
});

// PATCH /api/admin/settings — Including the Marketplace Launch Gate!
router.patch('/settings', requireAdmin, (req, res) => {
  if (MARKETPLACE_RELEASED && typeof req.body?.marketplace_live === 'boolean') {
    setSetting('marketplace_live', req.body.marketplace_live ? 'true' : 'false');
  }
  if (typeof req.body?.global_notice === 'string') {
    setSetting('global_notice', req.body.global_notice.slice(0, 400));
  }
  if (typeof req.body?.registration_open === 'boolean') {
    setSetting('registration_open', req.body.registration_open ? 'true' : 'false');
  }

  res.json({
    settings: {
      site_name: getSetting('site_name', 'Homebrewt.com'),
      global_notice: publicNotice(getSetting('global_notice', '')),
      marketplace_live: isMarketplaceLive(),
      registration_open: getSetting('registration_open', 'true') === 'true',
    },
  });
});

// PATCH /api/admin/users/:id — Promote/Demote Role, Verify Dev, Ban, Warn
router.patch('/users/:id', requireAdmin, (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  const validRoles: UserRole[] = ['member', 'verified_studio', 'jr_vip', 'exec_vip', 'moderator', 'admin'];

  if (typeof req.body?.role === 'string' && validRoles.includes(req.body.role as UserRole)) {
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(req.body.role, targetId);
    awardEligibleTrophies(targetId);
    createNotification({
      userId: targetId,
      actorId: req.user!.id,
      type: 'rank',
      title: `Your membership role was updated to ${req.body.role.replace('_', ' ').toUpperCase()}`,
      message: 'Updated by Homebrewt Administration.',
      link: '/upgrades',
    });
  }
  if (typeof req.body?.is_verified_dev === 'boolean') {
    db.prepare('UPDATE users SET is_verified_dev = ? WHERE id = ?').run(req.body.is_verified_dev ? 1 : 0, targetId);
  }
  if (typeof req.body?.is_banned === 'boolean') {
    db.prepare('UPDATE users SET is_banned = ?, ban_reason = ? WHERE id = ?').run(
      req.body.is_banned ? 1 : 0,
      req.body.ban_reason ?? null,
      targetId,
    );
  }
  if (typeof req.body?.warn_reason === 'string' && req.body.warn_reason.trim().length > 2) {
    db.prepare('INSERT INTO warnings (user_id, moderator_id, points, reason) VALUES (?, ?, ?, ?)').run(
      targetId,
      req.user!.id,
      Number(req.body.warn_points || 1),
      req.body.warn_reason.trim(),
    );
    db.prepare('UPDATE users SET warnings_count = warnings_count + 1 WHERE id = ?').run(targetId);
  }

  const updated = queryOne<Record<string, any>>('SELECT * FROM users WHERE id = ?', targetId);
  res.json({ user: updated ? serializeUser(updated, true) : null });
});

// PATCH /api/admin/reports/:id — Resolve / Dismiss Mod Report
router.patch('/reports/:id', requireStaff, (req: AuthedRequest, res) => {
  const status = req.body?.status === 'dismissed' ? 'dismissed' : 'resolved';
  const note = String(req.body?.resolution_note || '').trim().slice(0, 300);
  db.prepare(
    'UPDATE reports SET status = ?, moderator_id = ?, resolution_note = ? WHERE id = ?',
  ).run(status, req.user!.id, note || null, Number(req.params.id));
  res.json({ ok: true });
});

// PATCH /api/admin/marketplace/listings/:id — BHW-Style Mod Review Approval
router.patch('/marketplace/listings/:id', requireStaff, (req: AuthedRequest, res) => {
  const allowed = ['draft', 'pending_review', 'approved_staged', 'live', 'rejected', 'paused'];
  const status = String(req.body?.status || 'approved_staged');
  if (!allowed.includes(status)) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  const notes = typeof req.body?.mod_review_notes === 'string' ? req.body.mod_review_notes.slice(0, 500) : null;
  db.prepare(
    'UPDATE marketplace_listings SET status = ?, mod_review_notes = COALESCE(?, mod_review_notes), reviewed_by = ? WHERE id = ?',
  ).run(status, notes, req.user!.id, Number(req.params.id));
  res.json({ ok: true });
});

router.patch('/marketplace/waitlist/:id', requireStaff, (req, res) => {
  const status = String(req.body?.status || 'approved_founding');
  db.prepare('UPDATE marketplace_waitlist SET status = ? WHERE id = ?').run(status, Number(req.params.id));
  res.json({ ok: true });
});

// POST /api/admin/forums — Add new Forum Board on the fly
router.post('/forums', requireAdmin, (req, res) => {
  const categoryId = Number(req.body?.category_id);
  const name = String(req.body?.name || '').trim();
  const description = String(req.body?.description || '').trim();
  const icon = String(req.body?.icon || 'MessageSquare').trim();
  const minRoleRead = String(req.body?.min_role_read || 'guest');
  const minRolePost = String(req.body?.min_role_post || 'member');

  if (!categoryId || !queryOne(`SELECT id FROM ${visibleCategories} WHERE id = ?`, categoryId) || name.length < 3) {
    res.status(400).json({ error: 'Category and board name (3+ chars) are required.' });
    return;
  }
  const slug = `${slugify(name)}-${Date.now().toString(36).slice(-3)}`;
  const result = db
    .prepare(
      `INSERT INTO forums (category_id, name, slug, description, icon, sort_order, min_role_read, min_role_post)
       VALUES (?, ?, ?, ?, ?, 99, ?, ?)`,
    )
    .run(categoryId, name, slug, description, icon, minRoleRead, minRolePost);

  res.status(201).json({ id: Number(result.lastInsertRowid), slug });
});

export default router;
