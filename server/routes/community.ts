import { publicPost, visibleForums, visibleProfilePosts } from '../lib/visibility.ts';
import { MARKETPLACE_RELEASED } from '../../shared/marketplace.ts';
import path from 'node:path';
import { guardWrite,limit } from '../lib/protection.ts';
import { r2Enabled } from '../lib/media.ts';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { getStore } from '@netlify/blobs';
import { IS_NETLIFY, UPLOADS_DIR, db, queryAll, queryOne, safeJsonParse } from '../lib/db.ts';
import {
  type AuthedRequest,
  createNotification,
  requireAuth,
  serializeUser,
} from '../lib/auth.ts';
import { hydrateThreadListRows } from './forums.ts';

const router = Router();

function makeUploadFilename(originalname: string): string {
  const ext = path.extname(originalname).toLowerCase() || '.bin';
  const safeExt = /^[.a-z0-9]{1,8}$/.test(ext) ? ext : '.bin';
  return `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
}

// Local disk storage OR Netlify Blobs memory storage
const storage = IS_NETLIFY
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
      filename: (_req, file, cb) => cb(null, makeUploadFilename(file.originalname)),
    });

const upload = multer({
  storage,
  limits: { fileSize: IS_NETLIFY ? 5.5 * 1024 * 1024 : 150 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok =
      file.mimetype.startsWith('image/') ||
      file.mimetype.startsWith('video/') ||
      /\.(png|jpe?g|webp|gif|mp4|webm|mov|ogg)$/i.test(file.originalname);
    if (ok) cb(null, true);
    else cb(new Error('Only image (PNG/JPG/WEBP/GIF) and video (MP4/WEBM/MOV) files are allowed.'));
  },
});

// POST /api/upload — Multipart Image/Video upload (Local disk or Netlify Blobs)
router.post('/upload', requireAuth, (req:AuthedRequest,res,next)=>{
  if (r2Enabled()) return res.status(409).json({error:'Refresh the page to use direct uploads.'});
  if (limit(res,'uploads',String(req.user!.id),60,3600)) next();
}, upload.single('file'), async (req: AuthedRequest, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No file uploaded.' });
    return;
  }
  const maxBytes = req.user!.role_meta.maxUploadMb * 1024 * 1024;
  if (req.file.size > maxBytes) {
    res.status(413).json({
      error: `File exceeds your rank upload limit (${req.user!.role_meta.maxUploadMb}MB). Upgrade to Jr. VIP for 100MB+ uploads!`,
    });
    return;
  }
  const isVideo =
    req.file.mimetype.startsWith('video/') || /\.(mp4|webm|mov|ogg)$/i.test(req.file.originalname);

  let filename = req.file.filename;
  if (IS_NETLIFY && req.file.buffer) {
    filename = makeUploadFilename(req.file.originalname);
    const store = getStore({ name: 'homebrewt-uploads', consistency: 'strong' });
    const ab = req.file.buffer.buffer.slice(
      req.file.buffer.byteOffset,
      req.file.buffer.byteOffset + req.file.buffer.byteLength,
    ) as ArrayBuffer;
    await store.set(filename, ab, {
      metadata: { contentType: req.file.mimetype || 'application/octet-stream' },
    });
  }

  res.status(201).json({
    url: `/uploads/${filename}`,
    media_type: isVideo ? 'video' : 'image',
    mime_type: req.file.mimetype,
    file_size: req.file.size,
    original_name: req.file.originalname,
  });
});

// GET /api/media — Global Media Showcase Gallery
router.get('/media', (req: AuthedRequest, res) => {
  const mediaType = String(req.query.type || '').trim();
  const engine = String(req.query.engine || '').trim();
  const q = String(req.query.q || '').trim();
  const canVip = req.user?.role_meta.canAccessJrVip ? 1 : 0;

  const whereParts = [canVip ? '1=1' : "f.min_role_read = 'guest'"];
  const params: unknown[] = [];

  if (mediaType && ['image', 'video', 'embed', 'before_after'].includes(mediaType)) {
    whereParts.push('m.media_type = ?');
    params.push(mediaType);
  }
  if (engine) {
    whereParts.push('t.engine LIKE ?');
    params.push(`%${engine}%`);
  }
  if (q) {
    whereParts.push('(m.title LIKE ? OR m.caption LIKE ? OR t.title LIKE ? OR u.username LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }

  const items = queryAll<Record<string, any>>(
    `SELECT m.*, p.post_number, t.title as thread_title, t.slug as thread_slug, t.engine,
            f.name as forum_name, f.slug as forum_slug,
            u.username as author_username, u.role as author_role
     FROM media_items m
     JOIN posts p ON p.id = m.post_id
     JOIN threads t ON t.id = m.thread_id
     JOIN ${visibleForums} f ON f.id = t.forum_id
     JOIN users u ON u.id = m.user_id
     WHERE ${whereParts.join(' AND ')}
     ORDER BY m.created_at DESC LIMIT 80`,
    ...params,
  );

  res.json({ items });
});

// GET /api/blueprints — Global AI Prompt & Workflow Blueprint Library
router.get('/blueprints', (req, res) => {
  const category = String(req.query.category || '').trim();
  const q = String(req.query.q || '').trim();

  const whereParts = ['1=1'];
  const params: unknown[] = [];
  if (category) {
    whereParts.push('pb.category = ?');
    params.push(category);
  }
  if (q) {
    whereParts.push('(pb.title LIKE ? OR pb.tool_name LIKE ? OR pb.prompt_text LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const items = queryAll<Record<string, any>>(
    `SELECT pb.*, u.username as author_username, u.role as author_role,
            t.title as thread_title, t.slug as thread_slug
     FROM prompt_blueprints pb
     JOIN users u ON u.id = pb.user_id
     LEFT JOIN threads t ON t.id = pb.thread_id
     WHERE (t.forum_id IS NULL OR t.forum_id IN (SELECT id FROM ${visibleForums})) AND ${whereParts.join(' AND ')}
     ORDER BY pb.copies_count DESC, pb.created_at DESC LIMIT 60`,
    ...params,
  ).map((b) => ({
    ...b,
    parameters: safeJsonParse(b.parameters_json, {}),
  }));

  res.json({ items });
});

router.post('/blueprints/:id/copy', (req, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE prompt_blueprints SET copies_count = copies_count + 1 WHERE id = ?').run(id);
  const row = queryOne<{ copies_count: number }>('SELECT copies_count FROM prompt_blueprints WHERE id = ?', id);
  res.json({ copies_count: Number(row?.copies_count || 0) });
});

router.post('/blueprints/:id/fork', requireAuth, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE prompt_blueprints SET forks_count = forks_count + 1 WHERE id = ?').run(id);
  const row = queryOne<{ forks_count: number }>('SELECT forks_count FROM prompt_blueprints WHERE id = ?', id);
  res.json({ forks_count: Number(row?.forks_count || 0) });
});

// GET /api/tools & POST /api/tools/:id/vote — AI Stack Tool Radar
router.get('/tools', (req: AuthedRequest, res) => {
  const category = String(req.query.category || '').trim();
  const q = String(req.query.q || '').trim();
  const whereParts = ['1=1'];
  const params: unknown[] = [];
  if (category) {
    whereParts.push('tr.category = ?');
    params.push(category);
  }
  if (q) {
    whereParts.push('(tr.name LIKE ? OR tr.description LIKE ? OR tr.best_for LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  const tools = queryAll<Record<string, any>>(
    `SELECT tr.*, t.slug as featured_thread_slug, t.title as featured_thread_title
     FROM tool_radar tr
     LEFT JOIN threads t ON t.id = tr.featured_thread_id AND t.forum_id IN (SELECT id FROM ${visibleForums})
     WHERE ${whereParts.join(' AND ')}
     ORDER BY tr.rating_avg DESC, tr.votes_count DESC`,
    ...params,
  );

  const myVotes = new Map<number, number>();
  if (req.user) {
    const votes = queryAll<{ tool_id: number; score: number }>(
      'SELECT tool_id, score FROM tool_radar_votes WHERE user_id = ?',
      req.user.id,
    );
    for (const v of votes) myVotes.set(Number(v.tool_id), Number(v.score));
  }

  res.json({
    tools: tools.map((t) => ({
      ...t,
      my_vote: myVotes.get(Number(t.id)) ?? null,
    })),
  });
});

router.post('/tools/:id/vote', requireAuth, (req: AuthedRequest, res) => {
  const toolId = Number(req.params.id);
  const score = Math.min(5, Math.max(1, Number(req.body?.score || 5)));
  const tool = queryOne<Record<string, any>>('SELECT * FROM tool_radar WHERE id = ?', toolId);
  if (!tool) {
    res.status(404).json({ error: 'Tool not found.' });
    return;
  }

  const existing = queryOne<{ score: number }>(
    'SELECT score FROM tool_radar_votes WHERE tool_id = ? AND user_id = ?',
    toolId,
    req.user!.id,
  );

  db.prepare(
    `INSERT INTO tool_radar_votes (tool_id, user_id, score, pros, cons)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(tool_id, user_id) DO UPDATE SET score = excluded.score, pros = excluded.pros, cons = excluded.cons`,
  ).run(toolId, req.user!.id, score, req.body?.pros ?? null, req.body?.cons ?? null);

  // Recalculate blended average preserving baseline seed weight
  const prevCount = Number(tool.votes_count || 0);
  const prevAvg = Number(tool.rating_avg || 0);
  const newCount = existing ? prevCount : prevCount + 1;
  const totalSum = prevAvg * prevCount - (existing ? Number(existing.score) : 0) + score;
  const newAvg = Number((totalSum / Math.max(1, newCount)).toFixed(2));

  db.prepare('UPDATE tool_radar SET rating_avg = ?, votes_count = ? WHERE id = ?').run(newAvg, newCount, toolId);
  res.json({ rating_avg: newAvg, votes_count: newCount, my_vote: score });
});

// GET /api/members — Member Directory & BHW-Style Leaderboards
router.get('/members', (req, res) => {
  const sort = String(req.query.sort || 'posts');
  const roleFilter = String(req.query.role || '').trim();
  const stackFilter = String(req.query.stack || '').trim();
  const q = String(req.query.q || '').trim();

  const whereParts = ['is_banned = 0'];
  const params: unknown[] = [];

  if (roleFilter === 'staff') {
    whereParts.push("role IN ('admin', 'moderator')");
  } else if (roleFilter === 'vip') {
    whereParts.push("role IN ('jr_vip', 'exec_vip', 'verified_studio')");
  } else if (roleFilter) {
    whereParts.push('role = ?');
    params.push(roleFilter);
  }
  if (stackFilter) {
    whereParts.push('(engine_tags LIKE ? OR ai_stack_tags LIKE ?)');
    params.push(`%${stackFilter}%`, `%${stackFilter}%`);
  }
  if (q) {
    whereParts.push('(username LIKE ? OR custom_title LIKE ? OR bio LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }

  let orderBy = 'post_count DESC';
  if (sort === 'reactions') orderBy = 'reaction_score DESC';
  else if (sort === 'reputation') orderBy = 'reputation_score DESC';
  else if (sort === 'trophies') orderBy = 'trophy_points DESC';
  else if (sort === 'solutions') orderBy = 'solutions_count DESC';
  else if (sort === 'newest') orderBy = 'created_at DESC';

  const rows = queryAll<Record<string, any>>(
    `SELECT * FROM users WHERE ${whereParts.join(' AND ')} ORDER BY ${orderBy} LIMIT 60`,
    ...params,
  );
  res.json({ members: rows.map((u) => serializeUser(u)) });
});

// GET /api/users/:username — Full Profile
router.get('/users/:username', (req: AuthedRequest, res) => {
  const userRow = queryOne<Record<string, any>>('SELECT * FROM users WHERE username = ?', req.params.username);
  if (!userRow) {
    res.status(404).json({ error: 'Member not found.' });
    return;
  }

  const user = serializeUser(userRow, true);
  const trophies = queryAll(
    `SELECT t.*, ut.awarded_at
     FROM user_trophies ut
     JOIN trophies t ON t.id = ut.trophy_id
     WHERE ut.user_id = ?
     ORDER BY t.points DESC`,
    user.id,
  );

  const startedThreads = hydrateThreadListRows(
    queryAll<Record<string, any>>(
      `SELECT t.*, f.name as forum_name, f.slug as forum_slug,
              p.name as prefix_name, p.slug as prefix_slug, p.color as prefix_color, p.bg_color as prefix_bg_color,
              u.id as author_id, u.username as author_username, u.role as author_role, u.custom_title as author_custom_title,
              u.avatar_url as author_avatar_url, u.post_count as author_post_count, u.thread_count as author_thread_count,
              u.reaction_score as author_reaction_score, u.reputation_score as author_reputation_score,
              u.trophy_points as author_trophy_points, u.solutions_count as author_solutions_count,
              u.media_count as author_media_count, u.warnings_count as author_warnings_count,
              u.is_banned as author_is_banned, u.is_verified_dev as author_is_verified_dev,
              u.engine_tags as author_engine_tags, u.ai_stack_tags as author_ai_stack_tags,
              u.created_at as author_created_at, u.last_active_at as author_last_active_at
       FROM threads t
       JOIN ${visibleForums} f ON f.id = t.forum_id
       JOIN users u ON u.id = t.user_id
       LEFT JOIN prefixes p ON p.id = t.prefix_id
       WHERE t.user_id = ? AND f.min_role_read = 'guest'
       ORDER BY t.created_at DESC LIMIT 12`,
      user.id,
    ),
  );

  const recentPosts = queryAll(
    `SELECT p.id, p.post_number, p.content, p.created_at, p.reaction_count,
            t.title as thread_title, t.slug as thread_slug, f.name as forum_name
     FROM posts p
     JOIN threads t ON t.id = p.thread_id
     JOIN ${visibleForums} f ON f.id = t.forum_id
     WHERE p.user_id = ? AND f.min_role_read = 'guest'
     ORDER BY p.created_at DESC LIMIT 12`,
    user.id,
  );

  const media = queryAll(
    `SELECT m.*, t.title as thread_title, t.slug as thread_slug, p.post_number
     FROM media_items m
     JOIN threads t ON t.id = m.thread_id
     JOIN posts p ON p.id = m.post_id
     WHERE m.user_id = ? AND t.forum_id IN (SELECT id FROM ${visibleForums})
     ORDER BY m.created_at DESC LIMIT 16`,
    user.id,
  );

  const repLog = queryAll(
    `SELECT rl.*, fu.username as from_username, fu.role as from_role
     FROM reputation_logs rl
     JOIN users fu ON fu.id = rl.from_user_id
     WHERE rl.to_user_id = ?
     ORDER BY rl.created_at DESC LIMIT 20`,
    user.id,
  );

  const profilePosts = queryAll(
    `SELECT pp.*, a.username as author_username, a.role as author_role
     FROM ${visibleProfilePosts} pp
     JOIN users a ON a.id = pp.author_id
     WHERE pp.profile_user_id = ?
     ORDER BY pp.created_at DESC LIMIT 20`,
    user.id,
  );

  const followersCount = Number(
    (queryOne<{ c: number }>('SELECT COUNT(*) as c FROM follows WHERE following_id = ?', user.id) || { c: 0 }).c,
  );
  const followingCount = Number(
    (queryOne<{ c: number }>('SELECT COUNT(*) as c FROM follows WHERE follower_id = ?', user.id) || { c: 0 }).c,
  );
  const isFollowing = req.user
    ? Boolean(queryOne('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?', req.user.id, user.id))
    : false;

  res.json({
    user,
    trophies,
    started_threads: startedThreads,
    recent_posts: recentPosts.map(p => ({ ...p, content: publicPost(String(p.content)) })),
    media,
    reputation_log: repLog,
    profile_posts: profilePosts,
    followers_count: followersCount,
    following_count: followingCount,
    is_following: isFollowing,
  });
});

router.post('/users/:username/follow', requireAuth, (req: AuthedRequest, res) => {
  const target = queryOne<{ id: number; username: string }>('SELECT id, username FROM users WHERE username = ?', req.params.username);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (Number(target.id) === req.user!.id) {
    res.status(400).json({ error: 'Cannot follow yourself.' });
    return;
  }
  const existing = queryOne('SELECT 1 FROM follows WHERE follower_id = ? AND following_id = ?', req.user!.id, target.id);
  if (existing) {
    db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(req.user!.id, target.id);
    res.json({ following: false });
    return;
  }
  db.prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)').run(req.user!.id, target.id);
  createNotification({
    userId: Number(target.id),
    actorId: req.user!.id,
    type: 'follow',
    title: `${req.user!.username} started following you`,
    message: 'Check out their profile and AI game dev stack.',
    link: `/u/${req.user!.username}`,
  });
  res.json({ following: true });
});

router.post('/users/:username/profile-posts', requireAuth, (req: AuthedRequest, res) => {
  const target = queryOne<{ id: number; username: string }>('SELECT id, username FROM users WHERE username = ?', req.params.username);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const content = String(req.body?.content || '').trim().slice(0, 420);
  if (content.length < 2) {
    res.status(400).json({ error: 'Status update cannot be empty.' });
    return;
  }
  if (!guardWrite(req,res,'wall',content)) return;
  db.prepare('INSERT INTO profile_posts (profile_user_id, author_id, content) VALUES (?, ?, ?)').run(
    target.id,
    req.user!.id,
    content,
  );
  createNotification({
    userId: Number(target.id),
    actorId: req.user!.id,
    type: 'profile_post',
    title: `${req.user!.username} posted on your profile`,
    message: content.slice(0, 100),
    link: `/u/${target.username}`,
  });
  res.status(201).json({ ok: true });
});

// Bookmarks & Watched Threads
router.get('/bookmarks', requireAuth, (req: AuthedRequest, res) => {
  const items = queryAll(
    `SELECT b.*, p.post_number, p.content as post_excerpt,
            t.title as thread_title, t.slug as thread_slug,
            u.username as author_username, u.role as author_role
     FROM bookmarks b
     JOIN posts p ON p.id = b.post_id
     JOIN threads t ON t.id = b.thread_id
     JOIN users u ON u.id = p.user_id
     WHERE b.user_id = ? AND t.forum_id IN (SELECT id FROM ${visibleForums})
     ORDER BY b.created_at DESC`,
    req.user!.id,
  );
  res.json({ bookmarks: items.map(b => ({ ...b, post_excerpt: publicPost(String(b.post_excerpt)) })) });
});

router.get('/watched', requireAuth, (req: AuthedRequest, res) => {
  const threads = queryAll(
    `SELECT t.id, t.title, t.slug, t.reply_count, t.view_count, t.last_post_at,
            f.name as forum_name, f.slug as forum_slug,
            p.name as prefix_name, p.color as prefix_color, p.bg_color as prefix_bg_color
     FROM watched_items w
     JOIN threads t ON t.id = w.target_id
     JOIN ${visibleForums} f ON f.id = t.forum_id
     LEFT JOIN prefixes p ON p.id = t.prefix_id
     WHERE w.user_id = ? AND w.target_type = 'thread'
     ORDER BY t.last_post_at DESC`,
    req.user!.id,
  );
  res.json({ threads });
});

// Notifications
router.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
  const items = queryAll(
    `SELECT n.*, u.username as actor_username, u.avatar_url as actor_avatar
     FROM notifications n
     LEFT JOIN users u ON u.id = n.actor_id
     WHERE n.user_id = ? ${MARKETPLACE_RELEASED ? '' : "AND n.type <> 'marketplace'"}
     ORDER BY n.created_at DESC LIMIT 40`,
    req.user!.id,
  );
  res.json({ notifications: items });
});

router.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

router.post('/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
    Number(req.params.id),
    req.user!.id,
  );
  res.json({ ok: true });
});

// Private Conversations / Direct Messages
router.get('/conversations', requireAuth, (req: AuthedRequest, res) => {
  const convs = queryAll<Record<string, any>>(
    `SELECT c.*, cp.last_read_at,
            (SELECT content FROM conversation_messages WHERE conversation_id = c.id ORDER BY created_at DESC LIMIT 1) as last_message,
            (SELECT COUNT(*) FROM conversation_messages WHERE conversation_id = c.id) as message_count
     FROM conversations c
     JOIN conversation_participants cp ON cp.conversation_id = c.id
     WHERE cp.user_id = ?
     ORDER BY c.last_message_at DESC`,
    req.user!.id,
  );

  const hydrated = convs.map((c) => {
    const participants = queryAll(
      `SELECT u.id, u.username, u.role
       FROM conversation_participants cp
       JOIN users u ON u.id = cp.user_id
       WHERE cp.conversation_id = ?`,
      c.id,
    );
    return {
      ...c,
      is_unread: !c.last_read_at || String(c.last_message_at) > String(c.last_read_at),
      participants,
    };
  });

  res.json({ conversations: hydrated });
});

router.post('/conversations', requireAuth, (req: AuthedRequest, res) => {
  const recipientUsername = String(req.body?.recipient || '').trim();
  const title = String(req.body?.title || '').trim().slice(0, 140);
  const content = String(req.body?.content || '').trim();

  if (!recipientUsername || title.length < 2 || content.length < 2) {
    res.status(400).json({ error: 'Recipient username, subject, and message are required.' });
    return;
  }
  const recipient = queryOne<{ id: number; username: string }>(
    'SELECT id, username FROM users WHERE username = ?',
    recipientUsername,
  );
  if (!recipient) {
    res.status(404).json({ error: `User "${recipientUsername}" not found.` });
    return;
  }

  if (!guardWrite(req,res,'dm',content)) return;
  const cRes = db
    .prepare('INSERT INTO conversations (title, creator_id) VALUES (?, ?)')
    .run(title, req.user!.id);
  const convId = Number(cRes.lastInsertRowid);

  db.prepare("INSERT INTO conversation_participants (conversation_id, user_id, last_read_at) VALUES (?, ?, datetime('now'))").run(
    convId,
    req.user!.id,
  );
  if (Number(recipient.id) !== req.user!.id) {
    db.prepare('INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?, ?)').run(
      convId,
      recipient.id,
    );
  }
  db.prepare('INSERT INTO conversation_messages (conversation_id, user_id, content) VALUES (?, ?, ?)').run(
    convId,
    req.user!.id,
    content,
  );

  createNotification({
    userId: Number(recipient.id),
    actorId: req.user!.id,
    type: 'pm',
    title: `New Conversation from ${req.user!.username}`,
    message: title,
    link: `/messages?c=${convId}`,
  });

  res.status(201).json({ id: convId });
});

router.get('/conversations/:id', requireAuth, (req: AuthedRequest, res) => {
  const convId = Number(req.params.id);
  const participant = queryOne(
    'SELECT 1 FROM conversation_participants WHERE conversation_id = ? AND user_id = ?',
    convId,
    req.user!.id,
  );
  if (!participant) {
    res.status(403).json({ error: 'Not a participant in this conversation.' });
    return;
  }

  db.prepare(
    "UPDATE conversation_participants SET last_read_at = datetime('now') WHERE conversation_id = ? AND user_id = ?",
  ).run(convId, req.user!.id);

  const conversation = queryOne('SELECT * FROM conversations WHERE id = ?', convId);
  const participants = queryAll(
    `SELECT u.id, u.username, u.role, u.custom_title
     FROM conversation_participants cp
     JOIN users u ON u.id = cp.user_id
     WHERE cp.conversation_id = ?`,
    convId,
  );
  const messages = queryAll(
    `SELECT cm.*, u.username as author_username, u.role as author_role
     FROM conversation_messages cm
     JOIN users u ON u.id = cm.user_id
     WHERE cm.conversation_id = ?
     ORDER BY cm.created_at ASC`,
    convId,
  );

  res.json({ conversation, participants, messages });
});

router.post('/conversations/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  const convId = Number(req.params.id);
  const content = String(req.body?.content || '').trim();
  if (content.length < 1) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }
  const participant = queryOne(
    'SELECT 1 FROM conversation_participants WHERE conversation_id = ? AND user_id = ?',
    convId,
    req.user!.id,
  );
  if (!participant) {
    res.status(403).json({ error: 'Not a participant in this conversation.' });
    return;
  }

  if (!guardWrite(req,res,'dm',content,convId)) return;
  db.prepare('INSERT INTO conversation_messages (conversation_id, user_id, content) VALUES (?, ?, ?)').run(
    convId,
    req.user!.id,
    content,
  );
  db.prepare("UPDATE conversations SET last_message_at = datetime('now') WHERE id = ?").run(convId);
  db.prepare(
    "UPDATE conversation_participants SET last_read_at = datetime('now') WHERE conversation_id = ? AND user_id = ?",
  ).run(convId, req.user!.id);

  const conv = queryOne<{ title: string }>('SELECT title FROM conversations WHERE id = ?', convId);
  const others = queryAll<{ user_id: number }>(
    'SELECT user_id FROM conversation_participants WHERE conversation_id = ? AND user_id != ?',
    convId,
    req.user!.id,
  );
  for (const o of others) {
    createNotification({
      userId: Number(o.user_id),
      actorId: req.user!.id,
      type: 'pm',
      title: `New DM from ${req.user!.username}`,
      message: `${conv?.title || 'Conversation'}: ${content.slice(0, 80)}`,
      link: `/messages?c=${convId}`,
    });
  }

  res.status(201).json({ ok: true });
});

export default router;
