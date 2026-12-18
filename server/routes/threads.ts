import { publicPost, visibleForums } from '../lib/visibility.ts';
import { Router, type Response } from 'express';
import { guardWrite, limit, type Submission } from '../lib/protection.ts';
import { validAttachments } from '../lib/media.ts';
import { readableForumIds } from '../lib/visibility.ts';
import { db, isMarketplaceLive, queryAll, queryOne, safeJsonParse, slugify } from '../lib/db.ts';
import {
  type AuthedRequest,
  awardEligibleTrophies,
  createNotification,
  requireAuth,
  requireStaff,
  serializeUser,
} from '../lib/auth.ts';
import { hasRoleAccess } from '../lib/ranks.ts';
import { notifyIndexNow } from '../lib/indexnow.ts';
import type { PollData, PostItem, ReactionType, UserRole } from '../../shared/types.ts';

const router = Router();

const VALID_REACTIONS: ReactionType[] = ['like', 'helpful', 'fire', 'mindblown', 'code', 'shipit'];

function findThreadByParam(slugOrId: string): Record<string, any> | null {
  if (/^\d+$/.test(slugOrId)) {
    return queryOne(
      `SELECT t.*, f.name as forum_name, f.slug as forum_slug, f.min_role_read, f.min_role_post, f.is_locked as forum_locked, f.is_marketplace,
              c.name as category_name, c.slug as category_slug, c.min_role_read as category_read,
              p.name as prefix_name, p.slug as prefix_slug, p.color as prefix_color, p.bg_color as prefix_bg_color
       FROM threads t
       JOIN ${visibleForums} f ON f.id = t.forum_id
       JOIN categories c ON c.id = f.category_id
       LEFT JOIN prefixes p ON p.id = t.prefix_id
       WHERE t.id = ?`,
      Number(slugOrId),
    );
  }
  return queryOne(
    `SELECT t.*, f.name as forum_name, f.slug as forum_slug, f.min_role_read, f.min_role_post, f.is_locked as forum_locked, f.is_marketplace,
            c.name as category_name, c.slug as category_slug, c.min_role_read as category_read,
            p.name as prefix_name, p.slug as prefix_slug, p.color as prefix_color, p.bg_color as prefix_bg_color
     FROM threads t
     JOIN ${visibleForums} f ON f.id = t.forum_id
     JOIN categories c ON c.id = f.category_id
     LEFT JOIN prefixes p ON p.id = t.prefix_id
     WHERE t.slug = ?`,
    slugOrId,
  );
}

function hydratePoll(threadId: number, userId?: number): PollData | null {
  const poll = queryOne<Record<string, any>>('SELECT * FROM polls WHERE thread_id = ?', threadId);
  if (!poll) return null;

  const options = queryAll<Record<string, any>>(
    `SELECT po.id, po.label, COUNT(pv.id) as votes
     FROM poll_options po
     LEFT JOIN poll_votes pv ON pv.option_id = po.id
     WHERE po.poll_id = ?
     GROUP BY po.id
     ORDER BY po.sort_order ASC, po.id ASC`,
    poll.id,
  );

  const totalVotes = options.reduce((acc, o) => acc + Number(o.votes || 0), 0);
  const userVotes = userId
    ? queryAll<{ option_id: number }>(
        'SELECT option_id FROM poll_votes WHERE poll_id = ? AND user_id = ?',
        poll.id,
        userId,
      ).map((v) => Number(v.option_id))
    : [];

  return {
    id: Number(poll.id),
    thread_id: Number(poll.thread_id),
    question: String(poll.question),
    allow_multiple: Boolean(poll.allow_multiple),
    is_closed: Boolean(poll.is_closed),
    total_votes: totalVotes,
    user_votes: userVotes,
    options: options.map((o) => {
      const votes = Number(o.votes || 0);
      return {
        id: Number(o.id),
        label: String(o.label),
        votes,
        pct: totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0,
      };
    }),
  };
}

// GET /api/threads/:slugOrId — Full Thread + Paginated Posts + Complete Thread Media Drawer
router.get('/threads/:slugOrId', (req: AuthedRequest, res) => {
  const thread = findThreadByParam(String(req.params.slugOrId));
  if (!thread) {
    res.status(404).json({ error: 'Thread not found.' });
    return;
  }

  const userRole: UserRole | 'guest' = req.user?.role ?? 'guest';
  const minRead = (thread.min_role_read || 'guest') as UserRole | 'guest';
  if (!hasRoleAccess(userRole, minRead)) {
    res.status(403).json({
      error: `This thread is in a restricted section (${minRead.toUpperCase()} required).`,
      required_role: minRead,
    });
    return;
  }

  // Increment view count
  db.prepare('UPDATE threads SET view_count = view_count + 1 WHERE id = ?').run(thread.id);

  const page = Math.max(1, Number(req.query.page || 1));
  const perPage = 15;
  const offset = (page - 1) * perPage;
  const opOnly = req.query.op_only === '1';

  const wherePosts = opOnly
    ? 'p.thread_id = ? AND (p.user_id = ? OR p.is_op_update = 1 OR p.post_number = 1)'
    : 'p.thread_id = ?';
  const postParams = opOnly ? [thread.id, thread.user_id] : [thread.id];

  const totalPosts = Number(
    (queryOne<{ c: number }>(`SELECT COUNT(*) as c FROM posts p WHERE ${wherePosts}`, ...postParams) || { c: 0 }).c,
  );

  const postRows = queryAll<Record<string, any>>(
    `SELECT p.*, u.id as u_id, u.username, u.role, u.custom_title, u.avatar_url, u.bio, u.signature,
            u.location, u.website, u.github_url, u.itch_url, u.steam_url, u.engine_tags, u.ai_stack_tags,
            u.post_count, u.thread_count, u.reaction_score, u.reputation_score, u.trophy_points,
            u.solutions_count, u.media_count, u.warnings_count, u.is_banned, u.is_verified_dev,
            u.created_at as u_created_at, u.last_active_at as u_last_active_at
     FROM posts p
     JOIN users u ON u.id = p.user_id
     WHERE ${wherePosts}
     ORDER BY p.post_number ASC
     LIMIT ? OFFSET ?`,
    ...postParams,
    perPage,
    offset,
  );

  // Fetch ALL media across the entire thread for the Thread Media Navigator & Lightbox!
  const allThreadMedia = queryAll<Record<string, any>>(
    `SELECT m.*, p.post_number, u.username as author_username, u.role as author_role
     FROM media_items m
     JOIN posts p ON p.id = m.post_id
     JOIN users u ON u.id = m.user_id
     WHERE m.thread_id = ?
     ORDER BY p.post_number ASC, m.sort_order ASC, m.id ASC`,
    thread.id,
  );

  const postIds = postRows.map((p) => Number(p.id));
  const mediaByPost = new Map<number, any[]>();
  const blueprintsByPost = new Map<number, any[]>();
  const reactionsByPost = new Map<number, Record<ReactionType, number>>();
  const myReactionByPost = new Map<number, ReactionType>();
  const bookmarkedSet = new Set<number>();

  for (const m of allThreadMedia) {
    const pid = Number(m.post_id);
    if (!mediaByPost.has(pid)) mediaByPost.set(pid, []);
    mediaByPost.get(pid)!.push(m);
  }

  if (postIds.length > 0) {
    const ph = postIds.map(() => '?').join(',');

    const bpRows = queryAll<Record<string, any>>(
      `SELECT pb.*, u.username as author_username, u.role as author_role
       FROM prompt_blueprints pb
       JOIN users u ON u.id = pb.user_id
       WHERE pb.post_id IN (${ph})`,
      ...postIds,
    );
    for (const bp of bpRows) {
      const pid = Number(bp.post_id);
      if (!blueprintsByPost.has(pid)) blueprintsByPost.set(pid, []);
      blueprintsByPost.get(pid)!.push({
        ...bp,
        parameters: safeJsonParse(bp.parameters_json, {}),
      });
    }

    const rRows = queryAll<Record<string, any>>(
      `SELECT post_id, reaction_type, COUNT(*) as c
       FROM reactions
       WHERE post_id IN (${ph})
       GROUP BY post_id, reaction_type`,
      ...postIds,
    );
    for (const r of rRows) {
      const pid = Number(r.post_id);
      if (!reactionsByPost.has(pid)) {
        reactionsByPost.set(pid, { like: 0, helpful: 0, fire: 0, mindblown: 0, code: 0, shipit: 0 });
      }
      reactionsByPost.get(pid)![r.reaction_type as ReactionType] = Number(r.c);
    }

    if (req.user) {
      const myR = queryAll<{ post_id: number; reaction_type: ReactionType }>(
        `SELECT post_id, reaction_type FROM reactions WHERE user_id = ? AND post_id IN (${ph})`,
        req.user.id,
        ...postIds,
      );
      for (const mr of myR) myReactionByPost.set(Number(mr.post_id), mr.reaction_type);

      const bms = queryAll<{ post_id: number }>(
        `SELECT post_id FROM bookmarks WHERE user_id = ? AND post_id IN (${ph})`,
        req.user.id,
        ...postIds,
      );
      for (const b of bms) bookmarkedSet.add(Number(b.post_id));
    }
  }

  const posts: PostItem[] = postRows.map((p) => {
    const pid = Number(p.id);
    const author = serializeUser({
      id: p.u_id,
      username: p.username,
      role: p.role,
      custom_title: p.custom_title,
      avatar_url: p.avatar_url,
      bio: p.bio,
      signature: p.signature,
      location: p.location,
      website: p.website,
      github_url: p.github_url,
      itch_url: p.itch_url,
      steam_url: p.steam_url,
      engine_tags: p.engine_tags,
      ai_stack_tags: p.ai_stack_tags,
      post_count: p.post_count,
      thread_count: p.thread_count,
      reaction_score: p.reaction_score,
      reputation_score: p.reputation_score,
      trophy_points: p.trophy_points,
      solutions_count: p.solutions_count,
      media_count: p.media_count,
      warnings_count: p.warnings_count,
      is_banned: p.is_banned,
      is_verified_dev: p.is_verified_dev,
      created_at: p.u_created_at,
      last_active_at: p.u_last_active_at,
    });

    return {
      id: pid,
      thread_id: Number(p.thread_id),
      user_id: Number(p.user_id),
      post_number: Number(p.post_number),
      content: publicPost(String(p.content)),
      is_op_update: Boolean(p.is_op_update),
      is_solution: Boolean(p.is_solution),
      edit_count: Number(p.edit_count || 0),
      edited_at: p.edited_at ?? null,
      edit_reason: p.edit_reason ?? null,
      reaction_count: Number(p.reaction_count || 0),
      created_at: String(p.created_at),
      author,
      media: mediaByPost.get(pid) ?? [],
      blueprints: blueprintsByPost.get(pid) ?? [],
      reactions: reactionsByPost.get(pid) ?? { like: 0, helpful: 0, fire: 0, mindblown: 0, code: 0, shipit: 0 },
      my_reaction: myReactionByPost.get(pid) ?? null,
      is_bookmarked: bookmarkedSet.has(pid),
    };
  });

  const playtests = queryAll<Record<string, any>>(
    `SELECT pr.*, u.username as author_username, u.role as author_role
     FROM playtest_reports pr
     JOIN users u ON u.id = pr.user_id
     WHERE pr.thread_id = ?
     ORDER BY pr.created_at DESC`,
    thread.id,
  );

  let isWatched = false;
  if (req.user) {
    isWatched = Boolean(
      queryOne(
        "SELECT 1 FROM watched_items WHERE user_id = ? AND target_type = 'thread' AND target_id = ?",
        req.user.id,
        thread.id,
      ),
    );
  }

  const prefixes = queryAll('SELECT * FROM prefixes ORDER BY name ASC');
  const forumsList = queryAll(`SELECT id, name, slug FROM ${visibleForums} ORDER BY category_id ASC, sort_order ASC`);

  res.json({
    thread: {
      id: Number(thread.id),
      forum_id: Number(thread.forum_id),
      forum_name: String(thread.forum_name),
      forum_slug: String(thread.forum_slug),
      public_page: thread.min_role_read === 'guest' && thread.category_read === 'guest',
      category_name: String(thread.category_name),
      user_id: Number(thread.user_id),
      prefix: thread.prefix_id
        ? {
            id: Number(thread.prefix_id),
            name: String(thread.prefix_name),
            slug: String(thread.prefix_slug),
            color: String(thread.prefix_color),
            bg_color: String(thread.prefix_bg_color),
          }
        : null,
      title: String(thread.title),
      slug: String(thread.slug),
      thread_type: thread.thread_type,
      is_pinned: Boolean(thread.is_pinned),
      is_locked: Boolean(thread.is_locked),
      is_featured: Boolean(thread.is_featured),
      is_solved: Boolean(thread.is_solved),
      solved_post_id: thread.solved_post_id ? Number(thread.solved_post_id) : null,
      view_count: Number(thread.view_count || 0) + 1,
      reply_count: Number(thread.reply_count || 0),
      media_count: allThreadMedia.length,
      reaction_count: Number(thread.reaction_count || 0),
      tags: safeJsonParse<string[]>(thread.tags, []),
      ai_stack: safeJsonParse<string[]>(thread.ai_stack, []),
      engine: thread.engine ?? null,
      progress_pct: thread.progress_pct !== null && thread.progress_pct !== undefined ? Number(thread.progress_pct) : null,
      build_url: thread.build_url ?? null,
      repo_url: thread.repo_url ?? null,
      bounty_points: Number(thread.bounty_points || 0),
      created_at: String(thread.created_at),
      last_post_at: String(thread.last_post_at),
      bumped_at: String(thread.bumped_at),
      is_watched: isWatched,
    },
    posts,
    all_media: allThreadMedia,
    poll: hydratePoll(Number(thread.id), req.user?.id),
    playtests,
    prefixes,
    forums_list: forumsList,
    pagination: {
      page,
      per_page: perPage,
      total: totalPosts,
      total_pages: Math.max(1, Math.ceil(totalPosts / perPage)),
    },
  });
});

// POST /api/threads — Create Thread with Media, Prompt Blueprint, Poll & Devlog Metadata
router.post('/threads', requireAuth, (req: AuthedRequest, res) => publishThread(req,res));
function publishThread(req:Submission,res:Response,reviewed=false) {
  const u = req.user!;
  const forumId = Number(req.body?.forum_id);
  const title = String(req.body?.title || '').trim();
  const content = String(req.body?.content || '').trim();
  const prefixId = req.body?.prefix_id ? Number(req.body.prefix_id) : null;
  const threadType = String(req.body?.thread_type || 'discussion');
  const tags = Array.isArray(req.body?.tags) ? req.body.tags.map(String).filter(Boolean).slice(0, 8) : [];
  const aiStack = Array.isArray(req.body?.ai_stack) ? req.body.ai_stack.map(String).filter(Boolean).slice(0, 10) : [];
  const engine = req.body?.engine ? String(req.body.engine).trim().slice(0, 60) : null;
  const progressPct =
    req.body?.progress_pct !== undefined && req.body?.progress_pct !== null && req.body?.progress_pct !== ''
      ? Math.min(100, Math.max(0, Number(req.body.progress_pct)))
      : null;
  const buildUrl = req.body?.build_url ? String(req.body.build_url).trim().slice(0, 240) : null;
  const repoUrl = req.body?.repo_url ? String(req.body.repo_url).trim().slice(0, 240) : null;
  const bountyPoints = req.body?.bounty_points ? Math.max(0, Math.min(5000, Number(req.body.bounty_points))) : 0;
  const mediaList = Array.isArray(req.body?.media) ? req.body.media : [];
  const blueprint = req.body?.blueprint && req.body.blueprint.title && req.body.blueprint.prompt_text ? req.body.blueprint : null;
  const poll = req.body?.poll && req.body.poll.question && Array.isArray(req.body.poll.options) ? req.body.poll : null;

  if (!forumId || title.length < 4 || content.length < 5) {
    res.status(400).json({ error: 'Please provide a forum, a title (4+ chars), and post content.' });
    return;
  }

  const forum = queryOne<Record<string, any>>(`SELECT * FROM ${visibleForums} WHERE id = ?`, forumId);
  if (!forum) {
    res.status(404).json({ error: 'Target forum not found.' });
    return;
  }
  if (forum.is_marketplace && !isMarketplaceLive()) {
    res.status(403).json({
      error: 'Posting is closed for this board.',
    });
    return;
  }
  if (forum.is_locked && !u.role_meta.isStaff) {
    res.status(403).json({ error: 'This forum is locked.' });
    return;
  }
  if (!readableForumIds(u.role).includes(forumId) || !hasRoleAccess(u.role, (forum.min_role_post || 'member') as UserRole)) {
    res.status(403).json({ error: `Requires ${String(forum.min_role_post).toUpperCase()} rank to start threads here.` });
    return;
  }

  if (!validAttachments(u,mediaList)) return res.status(400).json({error:'Invalid attachment, owner or attachment count.'});
  if (!reviewed && !guardWrite(req,res,'thread',content)) return;
  const slug = `${slugify(title)}-${Date.now().toString(36)}`;
  const tRes = db
    .prepare(
      `INSERT INTO threads (
        forum_id, user_id, prefix_id, title, slug, thread_type, media_count,
        tags, ai_stack, engine, progress_pct, build_url, repo_url, bounty_points
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      forumId,
      u.id,
      prefixId,
      title,
      slug,
      threadType,
      mediaList.length,
      JSON.stringify(tags),
      JSON.stringify(aiStack),
      engine,
      progressPct,
      buildUrl,
      repoUrl,
      bountyPoints,
    );
  const threadId = Number(tRes.lastInsertRowid);

  const pRes = db
    .prepare(
      `INSERT INTO posts (thread_id, user_id, post_number, content, is_op_update)
       VALUES (?, ?, 1, ?, ?)`,
    )
    .run(threadId, u.id, content, threadType === 'devlog' ? 1 : 0);
  const postId = Number(pRes.lastInsertRowid);

  db.prepare('UPDATE threads SET last_post_id = ? WHERE id = ?').run(postId, threadId);

  // Attach media items
  mediaList.forEach((m: any, idx: number) => {
    if (!m?.url) return;
    db.prepare(
      `INSERT INTO media_items (post_id, thread_id, user_id, media_type, url, secondary_url, thumbnail_url, caption, title, mime_type, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      postId,
      threadId,
      u.id,
      m.media_type || 'image',
      String(m.url),
      m.secondary_url ? String(m.secondary_url) : null,
      m.thumbnail_url ? String(m.thumbnail_url) : null,
      m.caption ? String(m.caption).slice(0, 280) : null,
      m.title ? String(m.title).slice(0, 140) : null,
      m.mime_type ? String(m.mime_type) : null,
      idx,
    );
  });

  // Attach Prompt Blueprint if included
  if (blueprint) {
    db.prepare(
      `INSERT INTO prompt_blueprints (post_id, thread_id, user_id, title, tool_name, category, model_version, prompt_text, negative_prompt, parameters_json, output_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      postId,
      threadId,
      u.id,
      String(blueprint.title).slice(0, 140),
      String(blueprint.tool_name || 'ComfyUI / LLM').slice(0, 80),
      String(blueprint.category || 'general').slice(0, 40),
      blueprint.model_version ? String(blueprint.model_version).slice(0, 80) : null,
      String(blueprint.prompt_text),
      blueprint.negative_prompt ? String(blueprint.negative_prompt) : null,
      JSON.stringify(blueprint.parameters || {}),
      blueprint.output_notes ? String(blueprint.output_notes).slice(0, 300) : null,
    );
  }

  // Attach Poll if included
  if (poll) {
    const cleanOptions = poll.options.map((o: any) => String(o).trim()).filter(Boolean).slice(0, 10);
    if (cleanOptions.length >= 2) {
      const pollRes = db
        .prepare('INSERT INTO polls (thread_id, question, allow_multiple) VALUES (?, ?, ?)')
        .run(threadId, String(poll.question).slice(0, 180), poll.allow_multiple ? 1 : 0);
      const pollId = Number(pollRes.lastInsertRowid);
      cleanOptions.forEach((opt: string, i: number) => {
        db.prepare('INSERT INTO poll_options (poll_id, label, sort_order) VALUES (?, ?, ?)').run(pollId, opt, i + 1);
      });
    }
  }

  // Auto-watch own thread & update counters
  db.prepare("INSERT OR IGNORE INTO watched_items (user_id, target_type, target_id) VALUES (?, 'thread', ?)").run(
    u.id,
    threadId,
  );
  db.prepare(
    'UPDATE forums SET thread_count = thread_count + 1, post_count = post_count + 1, last_post_id = ? WHERE id = ?',
  ).run(postId, forumId);
  db.prepare(
    'UPDATE users SET thread_count = thread_count + 1, post_count = post_count + 1, media_count = media_count + ? WHERE id = ?',
  ).run(mediaList.length, u.id);

  awardEligibleTrophies(u.id);
  if (forum.min_role_read === 'guest' && !forum.is_marketplace) {
    notifyIndexNow([`/t/${slug}`, `/f/${forum.slug}`]);
  }

  res.status(201).json({ id: threadId, slug, post_id: postId });
}

// POST /api/threads/:id/posts — Reply to Thread
router.post('/threads/:id/posts', requireAuth, (req:AuthedRequest,res)=>publishReply(req,res));
function publishReply(req:Submission,res:Response,reviewed=false) {
  const u = req.user!;
  const threadId = Number(req.params.id);
  const content = String(req.body?.content || '').trim();
  const isOpUpdate = Boolean(req.body?.is_op_update);
  const mediaList = Array.isArray(req.body?.media) ? req.body.media : [];
  const blueprint = req.body?.blueprint && req.body.blueprint.title && req.body.blueprint.prompt_text ? req.body.blueprint : null;

  if (content.length < 2) {
    res.status(400).json({ error: 'Reply cannot be empty.' });
    return;
  }

  const thread = findThreadByParam(String(threadId));
  if (!thread) {
    res.status(404).json({ error: 'Thread not found.' });
    return;
  }
  if (thread.is_locked && !u.role_meta.isStaff) {
    res.status(403).json({ error: 'This thread is locked.' });
    return;
  }

  if (!readableForumIds(u.role).includes(Number(thread.forum_id)) || (!u.role_meta.isStaff && (thread.forum_locked || !hasRoleAccess(u.role, thread.min_role_post || 'member')))) {
    return res.status(403).json({error:'You cannot reply in this forum.'});
  }
  if (!validAttachments(u,mediaList)) return res.status(400).json({error:'Invalid attachment, owner or attachment count.'});
  if (!reviewed && !guardWrite(req,res,'reply',content,threadId)) return;
  const lastNumRow = queryOne<{ m: number }>('SELECT MAX(post_number) as m FROM posts WHERE thread_id = ?', threadId);
  const nextNum = Number(lastNumRow?.m || 0) + 1;

  const pRes = db
    .prepare(
      `INSERT INTO posts (thread_id, user_id, post_number, content, is_op_update)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(threadId, u.id, nextNum, content, isOpUpdate && Number(thread.user_id) === u.id ? 1 : 0);
  const postId = Number(pRes.lastInsertRowid);

  // Update Devlog progress if OP passed a new progress_pct
  if (Number(thread.user_id) === u.id && req.body?.progress_pct !== undefined && req.body?.progress_pct !== null) {
    const pct = Math.min(100, Math.max(0, Number(req.body.progress_pct)));
    db.prepare('UPDATE threads SET progress_pct = ? WHERE id = ?').run(pct, threadId);
  }

  mediaList.forEach((m: any, idx: number) => {
    if (!m?.url) return;
    db.prepare(
      `INSERT INTO media_items (post_id, thread_id, user_id, media_type, url, secondary_url, thumbnail_url, caption, title, mime_type, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      postId,
      threadId,
      u.id,
      m.media_type || 'image',
      String(m.url),
      m.secondary_url ? String(m.secondary_url) : null,
      m.thumbnail_url ? String(m.thumbnail_url) : null,
      m.caption ? String(m.caption).slice(0, 280) : null,
      m.title ? String(m.title).slice(0, 140) : null,
      m.mime_type ? String(m.mime_type) : null,
      idx,
    );
  });

  if (blueprint) {
    db.prepare(
      `INSERT INTO prompt_blueprints (post_id, thread_id, user_id, title, tool_name, category, model_version, prompt_text, negative_prompt, parameters_json, output_notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      postId,
      threadId,
      u.id,
      String(blueprint.title).slice(0, 140),
      String(blueprint.tool_name || 'ComfyUI / LLM').slice(0, 80),
      String(blueprint.category || 'general').slice(0, 40),
      blueprint.model_version ? String(blueprint.model_version).slice(0, 80) : null,
      String(blueprint.prompt_text),
      blueprint.negative_prompt ? String(blueprint.negative_prompt) : null,
      JSON.stringify(blueprint.parameters || {}),
      blueprint.output_notes ? String(blueprint.output_notes).slice(0, 300) : null,
    );
  }

  db.prepare(
    `UPDATE threads
     SET reply_count = reply_count + 1,
         media_count = media_count + ?,
         last_post_id = ?,
         last_post_at = datetime('now'),
         bumped_at = datetime('now'),
         updated_at = datetime('now')
     WHERE id = ?`,
  ).run(mediaList.length, postId, threadId);

  db.prepare('UPDATE forums SET post_count = post_count + 1, last_post_id = ? WHERE id = ?').run(postId, thread.forum_id);
  db.prepare('UPDATE users SET post_count = post_count + 1, media_count = media_count + ? WHERE id = ?').run(
    mediaList.length,
    u.id,
  );

  // Notify watchers
  const watchers = queryAll<{ user_id: number }>(
    "SELECT user_id FROM watched_items WHERE target_type = 'thread' AND target_id = ? AND notify_replies = 1",
    threadId,
  );
  const notified = new Set<number>([u.id]);
  for (const w of watchers) {
    if (!notified.has(Number(w.user_id))) {
      notified.add(Number(w.user_id));
      createNotification({
        userId: Number(w.user_id),
        actorId: u.id,
        type: 'reply',
        title: `${u.username} replied in "${String(thread.title).slice(0, 60)}"`,
        message: content.slice(0, 120),
        link: `/t/${thread.slug}#post-${nextNum}`,
      });
    }
  }

  // Notify @mentions
  const mentions = [...new Set((content.match(/@([a-zA-Z0-9_-]{3,24})/g) || []).map((m) => m.slice(1)))];
  for (const uname of mentions) {
    const target = queryOne<{ id: number }>('SELECT id FROM users WHERE username = ?', uname);
    if (target && !notified.has(Number(target.id))) {
      notified.add(Number(target.id));
      createNotification({
        userId: Number(target.id),
        actorId: u.id,
        type: 'mention',
        title: `${u.username} mentioned you in "${String(thread.title).slice(0, 55)}"`,
        message: content.slice(0, 120),
        link: `/t/${thread.slug}#post-${nextNum}`,
      });
    }
  }

  awardEligibleTrophies(u.id);
  if (thread.min_role_read==='guest' && thread.category_read==='guest') notifyIndexNow([`/t/${thread.slug}`]);
  res.status(201).json({ id: postId, post_number: nextNum });
}

router.post('/admin/held/:id',requireStaff,(req:AuthedRequest,res)=>{
  const held=queryOne<{id:number;thread_id:number|null;user_id:number;payload:string}>('SELECT * FROM held_posts WHERE id=?',req.params.id);
  if (!held) return res.status(404).json({error:'Already reviewed.'});
  const remove=()=>db.prepare('DELETE FROM held_posts WHERE id=?').run(held.id);
  if (req.body?.decision==='reject') { remove(); return res.json({ok:true}); }
  if (req.body?.decision!=='approve') return res.sendStatus(400);
  const author=queryOne<Record<string,any>>('SELECT * FROM users WHERE id=? AND is_banned=0',held.user_id);
  if (!author) return res.status(403).json({error:'Author is no longer eligible to post.'});
  const submission:Submission={body:JSON.parse(held.payload),params:{id:String(held.thread_id)},user:serializeUser(author,true)};
  db.exec('SAVEPOINT review');
  try {
    if (held.thread_id) publishReply(submission,res,true);
    else publishThread(submission,res,true);
    if (res.statusCode===201) remove();
    else db.exec('ROLLBACK TO review');
    db.exec('RELEASE review');
  } catch (error) {
    db.exec('ROLLBACK TO review; RELEASE review');
    throw error;
  }
});

// PATCH /api/posts/:id — Edit post with revision log
router.patch('/posts/:id', requireAuth, (req: AuthedRequest, res) => {
  const u = req.user!;
  const postId = Number(req.params.id);
  const content = String(req.body?.content || '').trim();
  const reason = String(req.body?.reason || '').trim().slice(0, 160);

  if (content.length < 2) {
    res.status(400).json({ error: 'Post content cannot be empty.' });
    return;
  }
  const post = queryOne<Record<string, any>>('SELECT * FROM posts WHERE id = ?', postId);
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (Number(post.user_id) !== u.id && !u.role_meta.isStaff) {
    res.status(403).json({ error: 'You can only edit your own posts.' });
    return;
  }

  if (!guardWrite(req,res,'edit',content)) return;
  db.prepare('INSERT INTO post_edits (post_id, editor_id, previous_content, reason) VALUES (?, ?, ?, ?)').run(
    postId,
    u.id,
    post.content,
    reason || null,
  );
  db.prepare(
    `UPDATE posts
     SET content = ?, edit_count = edit_count + 1, edited_at = datetime('now'), edited_by = ?, edit_reason = ?
     WHERE id = ?`,
  ).run(content, u.id, reason || null, postId);

  res.json({ ok: true });
});

router.get('/posts/:id/history', (req, res) => {
  const edits = queryAll(
    `SELECT pe.*, u.username as editor_username, u.role as editor_role
     FROM post_edits pe
     JOIN users u ON u.id = pe.editor_id
     WHERE pe.post_id = ?
     ORDER BY pe.created_at DESC`,
    Number(req.params.id),
  );
  res.json({ edits });
});

// POST /api/posts/:id/react — Multi-reaction toggle/switch
router.post('/posts/:id/react', requireAuth, (req: AuthedRequest, res) => {
  const u = req.user!;
  const postId = Number(req.params.id);
  const type = String(req.body?.reaction_type || 'like') as ReactionType;
  if (!VALID_REACTIONS.includes(type)) {
    res.status(400).json({ error: 'Invalid reaction type.' });
    return;
  }

  const post = queryOne<Record<string, any>>(
    'SELECT p.*, t.title as thread_title, t.slug as thread_slug FROM posts p JOIN threads t ON t.id = p.thread_id WHERE p.id = ?',
    postId,
  );
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }

  const existing = queryOne<{ id: number; reaction_type: string }>(
    'SELECT id, reaction_type FROM reactions WHERE post_id = ? AND user_id = ?',
    postId,
    u.id,
  );

  let myReaction: ReactionType | null = type;
  let delta = 0;

  if (existing && existing.reaction_type === type) {
    db.prepare('DELETE FROM reactions WHERE id = ?').run(existing.id);
    myReaction = null;
    delta = -1;
  } else if (existing) {
    db.prepare('UPDATE reactions SET reaction_type = ? WHERE id = ?').run(type, existing.id);
    delta = 0;
  } else {
    db.prepare('INSERT INTO reactions (post_id, user_id, reaction_type) VALUES (?, ?, ?)').run(postId, u.id, type);
    delta = 1;
    createNotification({
      userId: Number(post.user_id),
      actorId: u.id,
      type: 'reaction',
      title: `${u.username} reacted (${type}) to your post`,
      message: `In "${String(post.thread_title).slice(0, 65)}"`,
      link: `/t/${post.thread_slug}#post-${post.post_number}`,
    });
  }

  if (delta !== 0) {
    db.prepare('UPDATE posts SET reaction_count = MAX(0, reaction_count + ?) WHERE id = ?').run(delta, postId);
    db.prepare('UPDATE threads SET reaction_count = MAX(0, reaction_count + ?) WHERE id = ?').run(delta, post.thread_id);
    db.prepare('UPDATE users SET reaction_score = MAX(0, reaction_score + ?) WHERE id = ?').run(delta, post.user_id);
    if (delta > 0) awardEligibleTrophies(Number(post.user_id));
  }

  const counts = queryAll<{ reaction_type: ReactionType; c: number }>(
    'SELECT reaction_type, COUNT(*) as c FROM reactions WHERE post_id = ? GROUP BY reaction_type',
    postId,
  );
  const summary: Record<ReactionType, number> = { like: 0, helpful: 0, fire: 0, mindblown: 0, code: 0, shipit: 0 };
  for (const c of counts) summary[c.reaction_type] = Number(c.c);

  res.json({ reactions: summary, my_reaction: myReaction });
});

// POST /api/posts/:id/rep — Classic BHW +Rep / -Rep with comment & rank repPower!
router.post('/posts/:id/rep', requireAuth, (req: AuthedRequest, res) => {
  const u = req.user!;
  const postId = Number(req.params.id);
  const direction = req.body?.direction === 'down' ? -1 : 1;
  const comment = String(req.body?.comment || '').trim().slice(0, 200);
  if (comment.length < 3) {
    res.status(400).json({ error: 'Please add a brief reputation reason (3+ chars).' });
    return;
  }

  const post = queryOne<Record<string, any>>(
    'SELECT p.*, t.slug as thread_slug, t.title as thread_title FROM posts p JOIN threads t ON t.id = p.thread_id WHERE p.id = ?',
    postId,
  );
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (Number(post.user_id) === u.id) {
    res.status(400).json({ error: 'You cannot give reputation to yourself.' });
    return;
  }
  const already = queryOne('SELECT 1 FROM reputation_logs WHERE from_user_id = ? AND post_id = ?', u.id, postId);
  if (already) {
    res.status(409).json({ error: 'You already left reputation on this post.' });
    return;
  }

  const amount = direction * u.role_meta.repPower;
  db.prepare(
    'INSERT INTO reputation_logs (from_user_id, to_user_id, post_id, amount, comment) VALUES (?, ?, ?, ?, ?)',
  ).run(u.id, post.user_id, postId, amount, comment);
  db.prepare('UPDATE users SET reputation_score = reputation_score + ? WHERE id = ?').run(amount, post.user_id);

  createNotification({
    userId: Number(post.user_id),
    actorId: u.id,
    type: 'reputation',
    title: `${u.username} gave you ${amount > 0 ? `+${amount}` : amount} Reputation`,
    message: comment,
    link: `/t/${post.thread_slug}#post-${post.post_number}`,
  });
  if (amount > 0) awardEligibleTrophies(Number(post.user_id));

  res.json({ ok: true, amount });
});

// POST /api/posts/:id/bookmark
router.post('/posts/:id/bookmark', requireAuth, (req: AuthedRequest, res) => {
  const u = req.user!;
  const postId = Number(req.params.id);
  const post = queryOne<{ id: number; thread_id: number }>('SELECT id, thread_id FROM posts WHERE id = ?', postId);
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  const existing = queryOne<{ id: number }>('SELECT id FROM bookmarks WHERE user_id = ? AND post_id = ?', u.id, postId);
  if (existing) {
    db.prepare('DELETE FROM bookmarks WHERE id = ?').run(existing.id);
    res.json({ bookmarked: false });
    return;
  }
  db.prepare('INSERT INTO bookmarks (user_id, post_id, thread_id, label, note) VALUES (?, ?, ?, ?, ?)').run(
    u.id,
    postId,
    post.thread_id,
    String(req.body?.label || 'Saved').slice(0, 40),
    req.body?.note ? String(req.body.note).slice(0, 240) : null,
  );
  res.json({ bookmarked: true });
});

// POST /api/posts/:id/solution — Mark/Unmark Accepted Solution
router.post('/posts/:id/solution', requireAuth, (req: AuthedRequest, res) => {
  const u = req.user!;
  const postId = Number(req.params.id);
  const post = queryOne<Record<string, any>>(
    'SELECT p.*, t.user_id as thread_owner_id, t.slug as thread_slug, t.title as thread_title FROM posts p JOIN threads t ON t.id = p.thread_id WHERE p.id = ?',
    postId,
  );
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  if (Number(post.thread_owner_id) !== u.id && !u.role_meta.isStaff) {
    res.status(403).json({ error: 'Only the thread starter or Staff can mark a Solution.' });
    return;
  }

  const wasSolution = Boolean(post.is_solution);
  // Clear previous solutions in thread
  const prevSolutions = queryAll<{ id: number; user_id: number }>(
    'SELECT id, user_id FROM posts WHERE thread_id = ? AND is_solution = 1',
    post.thread_id,
  );
  for (const ps of prevSolutions) {
    db.prepare('UPDATE posts SET is_solution = 0 WHERE id = ?').run(ps.id);
    db.prepare('UPDATE users SET solutions_count = MAX(0, solutions_count - 1) WHERE id = ?').run(ps.user_id);
  }

  if (wasSolution) {
    db.prepare('UPDATE threads SET is_solved = 0, solved_post_id = NULL WHERE id = ?').run(post.thread_id);
    res.json({ is_solved: false, solved_post_id: null });
    return;
  }

  db.prepare('UPDATE posts SET is_solution = 1 WHERE id = ?').run(postId);
  db.prepare('UPDATE threads SET is_solved = 1, solved_post_id = ? WHERE id = ?').run(postId, post.thread_id);
  db.prepare('UPDATE users SET solutions_count = solutions_count + 1 WHERE id = ?').run(post.user_id);

  createNotification({
    userId: Number(post.user_id),
    actorId: u.id,
    type: 'solution',
    title: 'Your post was marked as the Accepted Solution!',
    message: String(post.thread_title),
    link: `/t/${post.thread_slug}#post-${post.post_number}`,
  });
  awardEligibleTrophies(Number(post.user_id));

  res.json({ is_solved: true, solved_post_id: postId });
});

// POST /api/posts/:id/report
router.post('/posts/:id/report', requireAuth, (req: AuthedRequest, res) => {
  const reason = String(req.body?.reason || '').trim().slice(0, 400);
  if (reason.length < 4) {
    res.status(400).json({ error: 'Please explain why you are reporting this post.' });
    return;
  }
  if (!limit(res,'reports',String(req.user!.id),12,3600)) return;
  db.prepare("INSERT INTO reports (reporter_id, target_type, target_id, reason) VALUES (?, 'post', ?, ?)").run(
    req.user!.id,
    Number(req.params.id),
    reason,
  );
  res.status(201).json({ ok: true, message: 'Report submitted to the Moderation Queue.' });
});

// POST /api/threads/:id/watch
router.post('/threads/:id/watch', requireAuth, (req: AuthedRequest, res) => {
  const tid = Number(req.params.id);
  const existing = queryOne<{ id: number }>(
    "SELECT id FROM watched_items WHERE user_id = ? AND target_type = 'thread' AND target_id = ?",
    req.user!.id,
    tid,
  );
  if (existing) {
    db.prepare('DELETE FROM watched_items WHERE id = ?').run(existing.id);
    res.json({ watched: false });
    return;
  }
  db.prepare("INSERT INTO watched_items (user_id, target_type, target_id) VALUES (?, 'thread', ?)").run(req.user!.id, tid);
  res.json({ watched: true });
});

// POST /api/threads/:id/bump — Classic BHW Thread Bump!
router.post('/threads/:id/bump', requireAuth, (req: AuthedRequest, res) => {
  const u = req.user!;
  const tid = Number(req.params.id);
  const thread = queryOne<Record<string, any>>('SELECT * FROM threads WHERE id = ?', tid);
  if (!thread) {
    res.status(404).json({ error: 'Thread not found.' });
    return;
  }
  if (!u.role_meta.canBumpThread && !u.role_meta.isStaff) {
    res.status(403).json({ error: 'Thread Bump requires Jr. VIP, Verified Studio, or Staff rank.' });
    return;
  }
  if (Number(thread.user_id) !== u.id && !u.role_meta.isStaff) {
    res.status(403).json({ error: 'You can only bump your own threads.' });
    return;
  }
  db.prepare("UPDATE threads SET bumped_at = datetime('now') WHERE id = ?").run(tid);
  res.json({ ok: true, message: 'Thread bumped to top of board!' });
});

// PATCH /api/threads/:id/moderate — Staff moderation & OP Devlog progress updates
router.patch('/threads/:id/moderate', requireAuth, (req: AuthedRequest, res) => {
  const u = req.user!;
  const tid = Number(req.params.id);
  const thread = queryOne<Record<string, any>>('SELECT * FROM threads WHERE id = ?', tid);
  if (!thread) {
    res.status(404).json({ error: 'Thread not found.' });
    return;
  }

  const isOwner = Number(thread.user_id) === u.id;
  if (!u.role_meta.isStaff && !isOwner) {
    res.status(403).json({ error: 'Insufficient permissions.' });
    return;
  }

  if (u.role_meta.isStaff) {
    if (typeof req.body?.is_pinned === 'boolean') {
      db.prepare('UPDATE threads SET is_pinned = ? WHERE id = ?').run(req.body.is_pinned ? 1 : 0, tid);
    }
    if (typeof req.body?.is_locked === 'boolean') {
      db.prepare('UPDATE threads SET is_locked = ? WHERE id = ?').run(req.body.is_locked ? 1 : 0, tid);
    }
    if (typeof req.body?.is_featured === 'boolean') {
      db.prepare('UPDATE threads SET is_featured = ? WHERE id = ?').run(req.body.is_featured ? 1 : 0, tid);
    }
    if (req.body?.forum_id && Number(req.body.forum_id) !== Number(thread.forum_id)) {
      if (!queryOne(`SELECT id FROM ${visibleForums} WHERE id = ?`, Number(req.body.forum_id))) {
        res.status(404).json({ error: 'Target forum not found.' });
        return;
      }
      db.prepare('UPDATE threads SET forum_id = ? WHERE id = ?').run(Number(req.body.forum_id), tid);
    }
    if (req.body?.prefix_id !== undefined) {
      db.prepare('UPDATE threads SET prefix_id = ? WHERE id = ?').run(req.body.prefix_id ? Number(req.body.prefix_id) : null, tid);
    }
  }

  if (req.body?.progress_pct !== undefined && req.body?.progress_pct !== null) {
    const pct = Math.min(100, Math.max(0, Number(req.body.progress_pct)));
    db.prepare('UPDATE threads SET progress_pct = ? WHERE id = ?').run(pct, tid);
  }
  if (typeof req.body?.build_url === 'string') {
    db.prepare('UPDATE threads SET build_url = ? WHERE id = ?').run(req.body.build_url.trim() || null, tid);
  }

  res.json({ ok: true });
});

// POST /api/threads/:id/poll/vote
router.post('/threads/:id/poll/vote', requireAuth, (req: AuthedRequest, res) => {
  const tid = Number(req.params.id);
  const poll = queryOne<Record<string, any>>('SELECT * FROM polls WHERE thread_id = ?', tid);
  if (!poll || poll.is_closed) {
    res.status(400).json({ error: 'Poll not available for voting.' });
    return;
  }
  const optionIds: number[] = Array.isArray(req.body?.option_ids)
    ? req.body.option_ids.map(Number)
    : req.body?.option_id
      ? [Number(req.body.option_id)]
      : [];

  if (optionIds.length === 0) {
    res.status(400).json({ error: 'Select at least one option.' });
    return;
  }

  db.prepare('DELETE FROM poll_votes WHERE poll_id = ? AND user_id = ?').run(poll.id, req.user!.id);
  const allowedIds = poll.allow_multiple ? optionIds : [optionIds[0]];
  for (const oid of allowedIds) {
    db.prepare('INSERT OR IGNORE INTO poll_votes (poll_id, option_id, user_id) VALUES (?, ?, ?)').run(
      poll.id,
      oid,
      req.user!.id,
    );
  }

  res.json({ poll: hydratePoll(tid, req.user!.id) });
});

// POST /api/threads/:id/playtests — Submit structured Playtest Scorecard!
router.post('/threads/:id/playtests', requireAuth, (req: AuthedRequest, res) => {
  const tid = Number(req.params.id);
  const platform = String(req.body?.platform || '').trim().slice(0, 120);
  const summary = String(req.body?.summary || '').trim().slice(0, 600);
  if (!platform || summary.length < 6) {
    res.status(400).json({ error: 'Provide your test platform and playtest summary.' });
    return;
  }

  if (!guardWrite(req,res,'playtest',summary)) return;
  const clampScore = (v: unknown) => Math.min(5, Math.max(1, Number(v || 4)));
  const fpsAvg = req.body?.fps_avg ? Math.max(1, Math.min(999, Number(req.body.fps_avg))) : null;

  db.prepare(
    `INSERT INTO playtest_reports
     (thread_id, user_id, platform, fps_avg, controls_score, ai_behavior_score, visuals_score, fun_score, summary, bugs_found)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    tid,
    req.user!.id,
    platform,
    fpsAvg,
    clampScore(req.body?.controls_score),
    clampScore(req.body?.ai_behavior_score),
    clampScore(req.body?.visuals_score),
    clampScore(req.body?.fun_score),
    summary,
    req.body?.bugs_found ? String(req.body.bugs_found).trim().slice(0, 500) : null,
  );

  const thread = queryOne<{ user_id: number; title: string; slug: string }>('SELECT user_id, title, slug FROM threads WHERE id = ?', tid);
  if (thread) {
    createNotification({
      userId: Number(thread.user_id),
      actorId: req.user!.id,
      type: 'playtest',
      title: `${req.user!.username} submitted a Playtest Scorecard`,
      message: `${platform}${fpsAvg ? ` • ${fpsAvg} FPS` : ''} — ${summary.slice(0, 90)}`,
      link: `/t/${thread.slug}`,
    });
  }

  const playtests = queryAll(
    `SELECT pr.*, u.username as author_username, u.role as author_role
     FROM playtest_reports pr
     JOIN users u ON u.id = pr.user_id
     WHERE pr.thread_id = ?
     ORDER BY pr.created_at DESC`,
    tid,
  );
  res.status(201).json({ playtests });
});

export default router;
