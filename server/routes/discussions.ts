import { Router } from 'express';
import { queryAll, safeJsonParse } from '../lib/db.ts';
import { requireAuth, type AuthedRequest } from '../lib/auth.ts';
import { publicPost, readableForumIds } from '../lib/visibility.ts';
import { guideSlug, guideTitle, trendWindow, type Discussion } from '../../shared/discussions.ts';
import { trendingJoin, trendingOrder } from '../lib/trending.ts';
import { homeIndex } from '../lib/home.ts';
import type { MediaItem } from '../../shared/types.ts';

const router = Router();

// One row per thread. Reading previews doesn't increment views or change the read position.
router.get('/discussions', (req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  if (req.query.order === 'following') return requireAuth(req, res, next);
  next();
}, (req: AuthedRequest, res) => {
  const forums = readableForumIds(req.user?.role ?? 'guest');
  if (!forums.length) return res.json({ threads: [], more: false });

  const offset = Math.max(0, Math.trunc(Number(req.query.offset)) || 0);
  const limit = 80;
  const following = req.query.order === 'following';
  const home = req.query.home === '1'
    ? homeIndex(forums, req.query.platform, req.query.window, following ? req.user!.id : undefined)
    : undefined;
  const trending = !home && req.query.order === 'trending';
  if (home && (!home.page.length || req.query.directory === '1')) {
    return res.json({ threads: [], more: false, counts: home.counts });
  }
  const ids = home?.page.map(row => row.id);
  const rows = queryAll<Record<string, any>>(
    `SELECT t.id, t.slug, t.title, t.thread_type, t.tags, t.ai_stack, t.engine, t.is_pinned, t.is_solved,
            t.created_at, t.last_post_at, t.view_count, t.reply_count, t.reaction_count,
            ${trending ? 'trend.repliers AS recent_repliers, trend.reactors AS recent_reactors,' : ''}
            f.slug AS forum_slug, f.name AS forum_name, u.username AS author, u.avatar_url AS avatar,
            lu.username AS latest_author, lu.avatar_url AS latest_avatar, op.id AS first_id,
            lp.post_number AS last_number, substr(op.content,1,2400) AS first, substr(lp.content,1,2400) AS latest,
            EXISTS(SELECT 1 FROM bookmarks b WHERE b.user_id=? AND b.post_id=op.id) AS saved,
            EXISTS(SELECT 1 FROM follows fl WHERE fl.follower_id=? AND fl.following_id=t.user_id) AS following_author
       FROM threads t
       JOIN forums f ON f.id=t.forum_id
       JOIN users u ON u.id=t.user_id
       JOIN posts op ON op.thread_id=t.id AND op.post_number=1
       JOIN posts lp ON lp.id=coalesce(t.last_post_id, op.id)
       JOIN users lu ON lu.id=lp.user_id
       ${trending ? trendingJoin(trendWindow(req.query.window)) : ''}
      WHERE f.id IN (${forums.map(() => '?').join(',')})
        ${ids ? 'AND t.id IN (' + ids.map(() => '?').join(',') + ')' : ''}
        ${following ? 'AND EXISTS (SELECT 1 FROM follows WHERE follower_id=? AND following_id=t.user_id)' : ''}
      ORDER BY ${trending ? trendingOrder : 't.last_post_at DESC, t.id DESC'} LIMIT ? OFFSET ?`,
    req.user?.id ?? null,
    req.user?.id ?? null,
    ...forums,
    ...(ids ?? []),
    ...(following ? [req.user!.id] : []),
    limit + 1,
    home ? 0 : offset,
  );
  if (home && ids) {
    rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    if (!home.fallback && !following) {
      for (const row of rows) {
        const rank = home.page[ids.indexOf(row.id)];
        row.recent_repliers = rank.repliers;
        row.recent_reactors = rank.reactors;
      }
    }
  }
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
        following_author: !!row.following_author,
        tags: safeJsonParse<string[]>(row.tags, []),
        ai_stack: safeJsonParse<string[]>(row.ai_stack, []),
      }) as Discussion,
  );
  res.json({ threads, more: home?.more ?? rows.length > limit, counts: home?.counts, fallback: home?.fallback });
});

export default router;
