import { Router } from 'express';
import { queryAll, safeJsonParse } from '../lib/db.ts';
import type { AuthedRequest } from '../lib/auth.ts';
import { hasRoleAccess } from '../lib/ranks.ts';
import { publicPost, visibleForums } from '../lib/visibility.ts';
import { guideSlug, guideTitle, type Discussion } from '../../shared/discussions.ts';
import type { MediaItem, UserRole } from '../../shared/types.ts';

const router = Router();

// One row per thread. Reading previews doesn't increment views or change the read position.
router.get('/discussions', (req: AuthedRequest, res) => {
  const role = req.user?.role ?? 'guest';
  const forums = queryAll<{
    id: number;
    min_role_read: UserRole | 'guest';
    category_role: UserRole | 'guest';
  }>(
    `SELECT f.id, f.min_role_read, c.min_role_read AS category_role
     FROM ${visibleForums} f JOIN categories c ON c.id=f.category_id`,
  ).filter((f) => hasRoleAccess(role, f.min_role_read) && hasRoleAccess(role, f.category_role));
  res.set('Cache-Control', 'private, no-store');
  if (!forums.length) return res.json({ threads: [], more: false });

  const offset = Math.max(0, Math.trunc(Number(req.query.offset)) || 0);
  const limit = 80;
  const rows = queryAll<Record<string, any>>(
    `SELECT t.id, t.slug, t.title, t.thread_type, t.tags, t.ai_stack, t.engine, t.is_pinned, t.is_solved,
            t.created_at, t.last_post_at, t.view_count, t.reply_count,
            f.slug AS forum_slug, f.name AS forum_name, u.username AS author, u.avatar_url AS avatar,
            lu.username AS latest_author, lu.avatar_url AS latest_avatar, op.id AS first_id,
            lp.post_number AS last_number, substr(op.content,1,2400) AS first, substr(lp.content,1,2400) AS latest,
            EXISTS(SELECT 1 FROM bookmarks b WHERE b.user_id=? AND b.post_id=op.id) AS saved
       FROM threads t
       JOIN forums f ON f.id=t.forum_id
       JOIN users u ON u.id=t.user_id
       JOIN posts op ON op.thread_id=t.id AND op.post_number=1
       JOIN posts lp ON lp.id=coalesce(t.last_post_id, op.id)
       JOIN users lu ON lu.id=lp.user_id
      WHERE f.id IN (${forums.map(() => '?').join(',')})
      ORDER BY t.last_post_at DESC, t.id DESC LIMIT ? OFFSET ?`,
    req.user?.id ?? null,
    ...forums.map((f) => f.id),
    limit + 1,
    offset,
  );
  const page = rows.slice(0, limit);
  const media = page.length
    ? queryAll<MediaItem>(
        `SELECT m.*, p.post_number FROM media_items m JOIN posts p ON p.id=m.post_id
      WHERE m.thread_id IN (${page.map(() => '?').join(',')}) ORDER BY p.post_number, m.sort_order, m.id`,
        ...page.map((t) => t.id),
      )
    : [];
  const threads = page.map(
    (row) =>
      ({
        ...row,
        title: row.slug === guideSlug ? guideTitle : row.title,
        first:
          row.slug === guideSlug
            ? 'Start with a one-room game, learn how sticky threads work and find your first playtest.'
            : publicPost(row.first).slice(0, 600),
        latest: publicPost(row.latest).slice(0, 600),
        media: media.filter((m) => m.thread_id === row.id),
        is_pinned: !!row.is_pinned || row.slug === guideSlug,
        is_solved: !!row.is_solved,
        saved: !!row.saved,
        tags: safeJsonParse<string[]>(row.tags, []),
        ai_stack: safeJsonParse<string[]>(row.ai_stack, []),
      }) as Discussion,
  );
  res.json({ threads, more: rows.length > limit });
});

export default router;
