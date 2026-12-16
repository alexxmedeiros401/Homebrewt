import { publicDescription, readableForumIds, visibleForums, visibleCategories, visibleProfilePosts, searchBody } from '../lib/visibility.ts';
import { trendingJoin, trendingOrder } from '../lib/trending.ts';
import { trendWindow } from '../../shared/discussions.ts';
import { Router } from 'express';
import { isMarketplaceLive, queryAll, queryOne, safeJsonParse } from '../lib/db.ts';
import { type AuthedRequest, serializeUser } from '../lib/auth.ts';
import { hasRoleAccess } from '../lib/ranks.ts';
import type { CategoryGroup, ForumNode, ThreadListItem, UserRole } from '../../shared/types.ts';

const router = Router();

export function hydrateThreadListRows(rows: Record<string, any>[]): ThreadListItem[] {
  if (rows.length === 0) return [];
  const threadIds = rows.map((r) => Number(r.id));
  const placeholders = threadIds.map(() => '?').join(',');

  // Fetch first media item per thread & video/image counts
  const mediaStats = queryAll<Record<string, any>>(
    `SELECT thread_id,
            SUM(CASE WHEN media_type = 'video' OR media_type = 'embed' THEN 1 ELSE 0 END) as video_count,
            SUM(CASE WHEN media_type = 'image' OR media_type = 'before_after' THEN 1 ELSE 0 END) as image_count
     FROM media_items
     WHERE thread_id IN (${placeholders})
     GROUP BY thread_id`,
    ...threadIds,
  );
  const statsMap = new Map<number, { video_count: number; image_count: number }>();
  for (const s of mediaStats) {
    statsMap.set(Number(s.thread_id), {
      video_count: Number(s.video_count || 0),
      image_count: Number(s.image_count || 0),
    });
  }

  const previews = queryAll<Record<string, any>>(
    `SELECT m.*
     FROM media_items m
     WHERE m.id IN (
       SELECT MIN(id) FROM media_items WHERE thread_id IN (${placeholders}) GROUP BY thread_id
     )`,
    ...threadIds,
  );
  const previewMap = new Map<number, any>();
  for (const p of previews) previewMap.set(Number(p.thread_id), p);

  return rows.map((r) => {
    const authorRow = {
      id: r.author_id,
      username: r.author_username,
      role: r.author_role,
      custom_title: r.author_custom_title,
      avatar_url: r.author_avatar_url,
      post_count: r.author_post_count,
      thread_count: r.author_thread_count,
      reaction_score: r.author_reaction_score,
      reputation_score: r.author_reputation_score,
      trophy_points: r.author_trophy_points,
      solutions_count: r.author_solutions_count,
      media_count: r.author_media_count,
      warnings_count: r.author_warnings_count,
      is_banned: r.author_is_banned,
      is_verified_dev: r.author_is_verified_dev,
      engine_tags: r.author_engine_tags,
      ai_stack_tags: r.author_ai_stack_tags,
      created_at: r.author_created_at,
      last_active_at: r.author_last_active_at,
    };
    const ms = statsMap.get(Number(r.id)) ?? { video_count: 0, image_count: 0 };

    return {
      id: Number(r.id),
      forum_id: Number(r.forum_id),
      forum_name: r.forum_name,
      forum_slug: r.forum_slug,
      user_id: Number(r.user_id),
      author: serializeUser(authorRow),
      prefix: r.prefix_id
        ? {
            id: Number(r.prefix_id),
            name: String(r.prefix_name),
            slug: String(r.prefix_slug),
            color: String(r.prefix_color),
            bg_color: String(r.prefix_bg_color),
            category_scope: null,
          }
        : null,
      title: String(r.title),
      slug: String(r.slug),
      thread_type: r.thread_type,
      is_pinned: Boolean(r.is_pinned),
      is_locked: Boolean(r.is_locked),
      is_featured: Boolean(r.is_featured),
      is_solved: Boolean(r.is_solved),
      solved_post_id: r.solved_post_id ? Number(r.solved_post_id) : null,
      view_count: Number(r.view_count || 0),
      reply_count: Number(r.reply_count || 0),
      media_count: Number(r.media_count || 0),
      video_count: ms.video_count,
      image_count: ms.image_count,
      reaction_count: Number(r.reaction_count || 0),
      tags: safeJsonParse<string[]>(r.tags, []),
      ai_stack: safeJsonParse<string[]>(r.ai_stack, []),
      engine: r.engine ?? null,
      progress_pct: r.progress_pct !== null && r.progress_pct !== undefined ? Number(r.progress_pct) : null,
      build_url: r.build_url ?? null,
      repo_url: r.repo_url ?? null,
      bounty_points: Number(r.bounty_points || 0),
      excerpt: r.first_post_excerpt ? String(r.first_post_excerpt).replace(/[#*`>\[\]]/g, '').slice(0, 180) : undefined,
      preview_media: previewMap.get(Number(r.id)) ?? null,
      last_post_at: String(r.last_post_at),
      bumped_at: String(r.bumped_at),
      created_at: String(r.created_at),
      last_poster: r.lp_user_id
        ? {
            id: Number(r.lp_user_id),
            username: String(r.lp_username),
            role: r.lp_role as UserRole,
            avatar_url: r.lp_avatar_url ?? null,
          }
        : null,
    };
  });
}

const THREAD_SELECT_SQL = `
  SELECT t.*,
         f.name as forum_name, f.slug as forum_slug,
         p.name as prefix_name, p.slug as prefix_slug, p.color as prefix_color, p.bg_color as prefix_bg_color,
         u.id as author_id, u.username as author_username, u.role as author_role, u.custom_title as author_custom_title,
         u.avatar_url as author_avatar_url, u.post_count as author_post_count, u.thread_count as author_thread_count,
         u.reaction_score as author_reaction_score, u.reputation_score as author_reputation_score,
         u.trophy_points as author_trophy_points, u.solutions_count as author_solutions_count,
         u.media_count as author_media_count, u.warnings_count as author_warnings_count,
         u.is_banned as author_is_banned, u.is_verified_dev as author_is_verified_dev,
         u.engine_tags as author_engine_tags, u.ai_stack_tags as author_ai_stack_tags,
         u.created_at as author_created_at, u.last_active_at as author_last_active_at,
         lp.user_id as lp_user_id, lpu.username as lp_username, lpu.role as lp_role, lpu.avatar_url as lp_avatar_url,
         (SELECT content FROM posts WHERE thread_id = t.id ORDER BY post_number ASC LIMIT 1) as first_post_excerpt
  FROM threads t
  JOIN ${visibleForums} f ON f.id = t.forum_id
  JOIN users u ON u.id = t.user_id
  LEFT JOIN prefixes p ON p.id = t.prefix_id
  LEFT JOIN posts lp ON lp.id = t.last_post_id
  LEFT JOIN users lpu ON lpu.id = lp.user_id
`;

// GET /api/forums — Forum Home Index
router.get('/forums', (req: AuthedRequest, res) => {
  const userRole: UserRole | 'guest' = req.user?.role ?? 'guest';
  const mktLive = isMarketplaceLive();

  const categories = queryAll<Record<string, any>>(
    `SELECT * FROM ${visibleCategories} ORDER BY is_marketplace DESC, sort_order ASC, id ASC`,
  );
  const forums = queryAll<Record<string, any>>(
    `SELECT f.*,
            lp.id as lp_id, lp.thread_id as lp_thread_id, lp.created_at as lp_created_at,
            lt.title as lp_thread_title, lt.slug as lp_thread_slug,
            lpf.name as lp_prefix_name, lpf.color as lp_prefix_color, lpf.bg_color as lp_prefix_bg,
            lu.id as lp_author_id, lu.username as lp_author_username, lu.role as lp_author_role, lu.avatar_url as lp_author_avatar
     FROM ${visibleForums} f
     LEFT JOIN posts lp ON lp.id = f.last_post_id
     LEFT JOIN threads lt ON lt.id = lp.thread_id
     LEFT JOIN prefixes lpf ON lpf.id = lt.prefix_id
     LEFT JOIN users lu ON lu.id = lp.user_id
     ORDER BY f.sort_order ASC, f.id ASC`,
  );

  const grouped: CategoryGroup[] = categories.map((cat) => {
    const catForums: ForumNode[] = forums
      .filter((f) => Number(f.category_id) === Number(cat.id))
      .map((f) => {
        const minRead = (f.min_role_read || 'guest') as UserRole | 'guest';
        const minPost = (f.min_role_post || 'member') as UserRole;
        const canRead = hasRoleAccess(userRole, minRead);
        const canPost =
          req.user !== undefined &&
          !f.is_locked &&
          (!f.is_marketplace || mktLive) &&
          hasRoleAccess(userRole, minPost);

        return {
          id: Number(f.id),
          category_id: Number(f.category_id),
          parent_forum_id: f.parent_forum_id ? Number(f.parent_forum_id) : null,
          name: String(f.name),
          slug: String(f.slug),
          description: publicDescription(String(f.description)),
          icon: String(f.icon || 'MessageSquare'),
          sort_order: Number(f.sort_order),
          min_role_read: minRead,
          min_role_post: minPost,
          is_locked: Boolean(f.is_locked),
          is_marketplace: Boolean(f.is_marketplace),
          thread_count: Number(f.thread_count || 0),
          post_count: Number(f.post_count || 0),
          can_read: canRead,
          can_post: canPost,
          last_post:
            canRead && f.lp_id
              ? {
                  post_id: Number(f.lp_id),
                  thread_id: Number(f.lp_thread_id),
                  thread_title: String(f.lp_thread_title),
                  thread_slug: String(f.lp_thread_slug),
                  prefix_name: f.lp_prefix_name ?? null,
                  prefix_color: f.lp_prefix_color ?? null,
                  prefix_bg: f.lp_prefix_bg ?? null,
                  author_id: Number(f.lp_author_id),
                  author_username: String(f.lp_author_username),
                  author_role: f.lp_author_role as UserRole,
                  author_avatar: f.lp_author_avatar ?? null,
                  created_at: String(f.lp_created_at),
                }
              : null,
        };
      });

    return {
      id: Number(cat.id),
      name: String(cat.name),
      slug: String(cat.slug),
      description: String(cat.description),
      sort_order: Number(cat.sort_order),
      is_marketplace: Boolean(cat.is_marketplace),
      min_role_read: (cat.min_role_read || 'guest') as UserRole | 'guest',
      forums: catForums,
    };
  });

  // Featured threads visible to this role
  const featuredRows = queryAll<Record<string, any>>(
    `${THREAD_SELECT_SQL}
     WHERE t.is_featured = 1 AND (f.min_role_read = 'guest' OR ? >= 3)
     ORDER BY t.bumped_at DESC LIMIT 5`,
    req.user?.role_meta.canAccessJrVip ? 3 : 0,
  );

  // Latest active threads for sidebar
  const latestRows = queryAll<Record<string, any>>(
    `${THREAD_SELECT_SQL}
     WHERE f.min_role_read = 'guest' OR ? >= 3
     ORDER BY t.last_post_at DESC LIMIT 8`,
    req.user?.role_meta.canAccessJrVip ? 3 : 0,
  );

  // Latest showcase media strip
  const latestMedia = queryAll<Record<string, any>>(
    `SELECT m.*, t.title as thread_title, t.slug as thread_slug, u.username as author_username, u.role as author_role,
            p.post_number
     FROM media_items m
     JOIN threads t ON t.id = m.thread_id
     JOIN ${visibleForums} f ON f.id = t.forum_id
     JOIN posts p ON p.id = m.post_id
     JOIN users u ON u.id = m.user_id
     WHERE f.min_role_read = 'guest'
     ORDER BY m.created_at DESC LIMIT 6`,
  );

  // Online users (active within 30 mins) + stats
  const onlineUsers = queryAll<Record<string, any>>(
    `SELECT id, username, role, post_count, reaction_score, custom_title, last_active_at
     FROM users
     WHERE is_banned = 0 AND last_active_at >= datetime('now', '-60 minutes')
     ORDER BY last_active_at DESC LIMIT 24`,
  ).map((u) => serializeUser(u));

  const stats = {
    threads: Number((queryOne<{ c: number }>('SELECT COUNT(*) as c FROM threads') || { c: 0 }).c),
    posts: Number((queryOne<{ c: number }>('SELECT COUNT(*) as c FROM posts') || { c: 0 }).c),
    members: Number((queryOne<{ c: number }>('SELECT COUNT(*) as c FROM users') || { c: 0 }).c),
    media: Number((queryOne<{ c: number }>('SELECT COUNT(*) as c FROM media_items') || { c: 0 }).c),
    blueprints: Number((queryOne<{ c: number }>('SELECT COUNT(*) as c FROM prompt_blueprints') || { c: 0 }).c),
    newest_member: queryOne<{ username: string; role: string }>(
      'SELECT username, role FROM users ORDER BY created_at DESC LIMIT 1',
    ),
    online_count: onlineUsers.length,
    guest_count: 148 + (Math.floor(Date.now() / 60000) % 37),
  };

  const profilePosts = queryAll<Record<string, any>>(
    `SELECT pp.*, a.username as author_username, a.role as author_role,
            t.username as target_username, t.role as target_role
     FROM ${visibleProfilePosts} pp
     JOIN users a ON a.id = pp.author_id
     JOIN users t ON t.id = pp.profile_user_id
     ORDER BY pp.created_at DESC LIMIT 6`,
  );

  const prefixes = queryAll('SELECT * FROM prefixes ORDER BY name ASC');

  res.json({
    categories: grouped,
    featured_threads: hydrateThreadListRows(featuredRows),
    latest_threads: hydrateThreadListRows(latestRows),
    latest_media: latestMedia,
    online_users: onlineUsers,
    profile_posts: profilePosts,
    stats,
    prefixes,
    marketplace_live: mktLive,
  });
});

// GET /api/forums/:slug — Single Forum Board + Paginated Filtered Threads
router.get('/forums/:slug', (req: AuthedRequest, res) => {
  const userRole: UserRole | 'guest' = req.user?.role ?? 'guest';
  const forum = queryOne<Record<string, any>>(
    `SELECT f.*, c.name as category_name, c.slug as category_slug, c.min_role_read as category_read
     FROM ${visibleForums} f
     JOIN categories c ON c.id = f.category_id
     WHERE f.slug = ?`,
    req.params.slug,
  );
  if (!forum) {
    res.status(404).json({ error: 'Forum not found.' });
    return;
  }

  forum.description = publicDescription(forum.description);
  const minRead = (forum.min_role_read || 'guest') as UserRole | 'guest';
  const canRead = hasRoleAccess(userRole, minRead);
  if (!canRead) {
    res.status(403).json({
      error: 'Restricted forum',
      required_role: minRead,
      forum: {
        id: Number(forum.id),
        name: String(forum.name),
        slug: String(forum.slug),
        description: publicDescription(String(forum.description)),
        min_role_read: minRead,
      },
    });
    return;
  }

  const page = Math.max(1, Number(req.query.page || 1));
  const perPage = 20;
  const offset = (page - 1) * perPage;

  const prefixSlug = typeof req.query.prefix === 'string' ? req.query.prefix.trim() : '';
  const typeFilter = typeof req.query.type === 'string' ? req.query.type.trim() : '';
  const hasMedia = req.query.has_media === '1';
  const solvedOnly = req.query.solved === '1';
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'latest';

  const whereParts = ['t.forum_id = ?'];
  const params: unknown[] = [forum.id];

  if (prefixSlug) {
    whereParts.push('p.slug = ?');
    params.push(prefixSlug);
  }
  if (typeFilter) {
    whereParts.push('t.thread_type = ?');
    params.push(typeFilter);
  }
  if (hasMedia) {
    whereParts.push('t.media_count > 0');
  }
  if (solvedOnly) {
    whereParts.push('t.is_solved = 1');
  }
  if (q) {
    whereParts.push('(t.title LIKE ? OR t.tags LIKE ? OR t.ai_stack LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  let orderBy = 't.is_pinned DESC, t.bumped_at DESC';
  if (sort === 'newest') orderBy = 't.is_pinned DESC, t.created_at DESC';
  else if (sort === 'views') orderBy = 't.is_pinned DESC, t.view_count DESC';
  else if (sort === 'replies') orderBy = 't.is_pinned DESC, t.reply_count DESC';
  else if (sort === 'reactions') orderBy = 't.is_pinned DESC, t.reaction_count DESC';

  const whereSql = whereParts.join(' AND ');
  const total = Number(
    (
      queryOne<{ c: number }>(
        `SELECT COUNT(*) as c FROM threads t LEFT JOIN prefixes p ON p.id = t.prefix_id WHERE ${whereSql}`,
        ...params,
      ) || { c: 0 }
    ).c,
  );

  const rows = queryAll<Record<string, any>>(
    `${THREAD_SELECT_SQL}
     WHERE ${whereSql}
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    ...params,
    perPage,
    offset,
  );

  const prefixes = queryAll('SELECT * FROM prefixes ORDER BY name ASC');
  const mktLive = isMarketplaceLive();
  const canPost =
    req.user !== undefined &&
    !forum.is_locked &&
    (!forum.is_marketplace || mktLive) &&
    hasRoleAccess(userRole, (forum.min_role_post || 'member') as UserRole);

  let isWatched = false;
  if (req.user) {
    isWatched = Boolean(
      queryOne(
        "SELECT 1 FROM watched_items WHERE user_id = ? AND target_type = 'forum' AND target_id = ?",
        req.user.id,
        forum.id,
      ),
    );
  }

  res.json({
    forum: {
      ...forum,
      is_locked: Boolean(forum.is_locked),
      is_marketplace: Boolean(forum.is_marketplace),
      can_read: true,
      can_post: canPost,
      is_watched: isWatched,
    },
    threads: hydrateThreadListRows(rows),
    prefixes,
    marketplace_live: mktLive,
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
  });
});

// GET /api/whats-new
router.get('/whats-new', (req: AuthedRequest, res) => {
  const tab = String(req.query.tab || 'latest');
  const forums = readableForumIds(req.user?.role ?? 'guest');
  res.set('Cache-Control', 'private, no-store');

  let orderBy = 't.last_post_at DESC';
  let extraWhere = '';
  let extraJoin = '';

  if (tab === 'trending') {
    extraJoin = trendingJoin(trendWindow(req.query.window));
    orderBy = trendingOrder;
  } else if (tab === 'devlogs') {
    extraWhere = "AND (t.thread_type = 'devlog' OR f.slug = 'my-ai-game-journey')";
  } else if (tab === 'playtests') {
    extraWhere = "AND (t.thread_type = 'playtest' OR f.slug = 'showcase-playtest')";
  } else if (tab === 'unanswered') {
    extraWhere = 'AND t.reply_count = 0';
    orderBy = 't.created_at DESC';
  } else if (tab === 'bounties') {
    extraWhere = "AND (t.bounty_points > 0 OR t.thread_type = 'bounty')";
  } else if (tab === 'media_threads') {
    extraWhere = 'AND t.media_count > 0';
    orderBy = 't.media_count DESC, t.last_post_at DESC';
  }

  const rows = queryAll<Record<string, any>>(
    `${THREAD_SELECT_SQL} ${extraJoin}
     WHERE f.id IN (${forums.map(() => '?').join(',') || 'NULL'}) ${extraWhere}
     ORDER BY ${orderBy}
     LIMIT 30`,
    ...forums,
  );

  const profilePosts = queryAll<Record<string, any>>(
    `SELECT pp.*, a.username as author_username, a.role as author_role,
            t.username as target_username, t.role as target_role
     FROM ${visibleProfilePosts} pp
     JOIN users a ON a.id = pp.author_id
     JOIN users t ON t.id = pp.profile_user_id
     ORDER BY pp.created_at DESC LIMIT 15`,
  );

  res.json({
    tab,
    threads: hydrateThreadListRows(rows),
    profile_posts: profilePosts,
  });
});

// GET /api/search
router.get('/search', (req: AuthedRequest, res) => {
  const q = String(req.query.q || '').trim();
  const forumSlug = String(req.query.forum || '').trim();
  const prefixSlug = String(req.query.prefix || '').trim();
  const author = String(req.query.author || '').trim();
  const hasMedia = req.query.has_media === '1';
  const solvedOnly = req.query.solved === '1';
  const canVip = req.user?.role_meta.canAccessJrVip ? 1 : 0;

  const whereParts = [canVip ? '1=1' : "f.min_role_read = 'guest'"];
  const params: unknown[] = [];

  if (q) {
    whereParts.push(
      `(t.title LIKE ? OR t.tags LIKE ? OR t.ai_stack LIKE ? OR EXISTS (SELECT 1 FROM posts sp WHERE sp.thread_id = t.id AND ${searchBody} LIKE ?))`,
    );
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (forumSlug) {
    whereParts.push('f.slug = ?');
    params.push(forumSlug);
  }
  if (prefixSlug) {
    whereParts.push('p.slug = ?');
    params.push(prefixSlug);
  }
  if (author) {
    whereParts.push('u.username LIKE ?');
    params.push(`%${author}%`);
  }
  if (hasMedia) whereParts.push('t.media_count > 0');
  if (solvedOnly) whereParts.push('t.is_solved = 1');

  const threads = hydrateThreadListRows(
    queryAll<Record<string, any>>(
      `${THREAD_SELECT_SQL}
       WHERE ${whereParts.join(' AND ')}
       ORDER BY t.last_post_at DESC LIMIT 40`,
      ...params,
    ),
  );

  const blueprints = q
    ? queryAll<Record<string, any>>(
        `SELECT pb.*, u.username as author_username, u.role as author_role, t.title as thread_title, t.slug as thread_slug
         FROM prompt_blueprints pb
         JOIN users u ON u.id = pb.user_id
         LEFT JOIN threads t ON t.id = pb.thread_id
         WHERE (pb.title LIKE ? OR pb.tool_name LIKE ? OR pb.prompt_text LIKE ?)
           AND (t.forum_id IS NULL OR t.forum_id IN (SELECT id FROM ${visibleForums}))
         ORDER BY pb.copies_count DESC LIMIT 12`,
        `%${q}%`,
        `%${q}%`,
        `%${q}%`,
      ).map((b) => ({
        ...b,
        parameters: safeJsonParse(b.parameters_json, {}),
      }))
    : [];

  const members = q
    ? queryAll<Record<string, any>>(
        `SELECT * FROM users
         WHERE username LIKE ? OR bio LIKE ? OR engine_tags LIKE ? OR ai_stack_tags LIKE ?
         ORDER BY post_count DESC LIMIT 12`,
        `%${q}%`,
        `%${q}%`,
        `%${q}%`,
        `%${q}%`,
      ).map((u) => serializeUser(u))
    : [];

  res.json({ query: q, threads, blueprints, members });
});

export default router;
