import { createHmac, randomUUID } from 'node:crypto';
import { Router } from 'express';
import { db, queryOne, saveNetlifyDbIfDirty, IS_NETLIFY } from './db.ts';
import { type AuthedRequest, requireAuth } from './auth.ts';
import { readableForumIds } from './visibility.ts';
import { allowance, mediaTypes, PART_BYTES } from '../../shared/media.ts';
import { limit } from './protection.ts';
import type { UserSummary } from '../../shared/types.ts';

export const mediaOrigin = () => process.env.HB_MEDIA_ORIGIN?.replace(/\/$/, '') || '';
export const r2Enabled = () => Boolean(mediaOrigin() && process.env.HB_MEDIA_SECRET);
export function mediaUrl(action: string, key: string, details: Record<string, unknown> = {}) {
  const data = Buffer.from(
    JSON.stringify({ ...details, action, key, exp: Date.now() + (action === 'part' ? 3600 : 900) * 1000 }),
  ).toString('base64url');
  const sig = createHmac('sha256', process.env.HB_MEDIA_SECRET!).update(data).digest('base64url');
  return mediaOrigin() + '/' + action + '/' + key + '?ticket=' + data + '.' + sig;
}
export async function mediaCall(
  action: string,
  key: string,
  details: Record<string, unknown>,
  method = 'POST',
  body?: BodyInit,
) {
  const response = await fetch(mediaUrl(action, key, details), {
    method,
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw Object.assign(new Error('Media service unavailable. Please retry.'), { status: 502 });
  return response;
}

export function publicLegacy(name: string) {
  return r2Enabled() && /^[\w.-]+$/.test(name) && process.env.HB_R2_LEGACY?.split(',').includes(name);
}

interface Upload {
  name: string;
  user_id: number;
  size: number;
  type: string;
  upload_id: string;
  ready: number;
}
const router = Router();
router.post('/media-upload', requireAuth, async (req: AuthedRequest, res) => {
  if (!r2Enabled()) return res.status(503).json({ error: 'Direct uploads are unavailable.' });
  const u = req.user!,
    rules = allowance(u);
  const { type, size } = req.body || {};
  if (!mediaTypes.includes(type) || !Number.isSafeInteger(size) || size < 12)
    return res.status(400).json({ error: 'Choose a supported image or video.' });
  const max = type.startsWith('image/') ? rules.image : rules.video;
  if (size > max * 1048576) return res.status(413).json({ error: 'File exceeds your ' + max + ' MB limit.' });
  if (!limit(res, 'uploads', String(u.id), 60, 3600)) return;
  const now = Date.now();
  db.prepare('DELETE FROM media_uploads WHERE ready=0 AND created<?').run(now - 86400000);
  const used = queryOne<{ total: number }>(
    'SELECT coalesce(sum(size),0) AS total FROM media_uploads WHERE user_id=? AND created>?',
    u.id,
    now - 86400000,
  )!.total;
  if (used + size > rules.daily * 1048576)
    return res
      .status(429)
      .json({ error: 'Your rolling 24-hour allowance is ' + rules.daily + ' MB, including reserved uploads.' });
  const name = randomUUID(),
    key = 'files/' + name;
  const { id } = await (await mediaCall('begin', key, { type })).json();
  db.prepare('INSERT INTO media_uploads(name,user_id,type,size,upload_id,created) VALUES(?,?,?,?,?,?)').run(
    name,
    u.id,
    type,
    size,
    id,
    now,
  );
  res
    .set('Cache-Control', 'no-store')
    .json({ name, partUrl: mediaUrl('part', key, { id, type, size }), partBytes: PART_BYTES });
});

router.post('/media-upload/:name/finish', requireAuth, async (req: AuthedRequest, res) => {
  if (!r2Enabled()) return res.sendStatus(503);
  const row = queryOne<Upload>(
    'SELECT * FROM media_uploads WHERE name=? AND user_id=? AND created>?',
    req.params.name,
    req.user!.id,
    Date.now() - 3600000,
  );
  if (!row) return res.status(404).json({ error: 'Upload expired or unavailable.' });
  const { name, size, type } = row;
  if (!row.ready) {
    const parts = req.body?.parts;
    if (
      !Array.isArray(parts) ||
      parts.length !== Math.ceil(size / PART_BYTES) ||
      parts.some((p, i) => p?.partNumber !== i + 1 || typeof p?.etag !== 'string' || p.etag.length > 128)
    )
      return res.status(400).json({ error: 'Upload incomplete.' });
    const key = 'files/' + name;
    // A successful R2 completion can outlive a conflicting Netlify snapshot save.
    const head = await fetch(mediaUrl('read', key), { method: 'HEAD', signal: AbortSignal.timeout(10000) });
    if (head.status === 404)
      await mediaCall('complete', key, { id: row.upload_id, size }, 'POST', JSON.stringify(parts));
    else if (!head.ok || Number(head.headers.get('content-length')) !== size) return res.sendStatus(502);
    db.prepare('UPDATE media_uploads SET ready=1,upload_id=NULL WHERE name=?').run(name);
    if (IS_NETLIFY) await saveNetlifyDbIfDirty();
  }
  res.json({
    url: '/api/media-file/' + name,
    media_type: type.startsWith('video/') ? 'video' : 'image',
    mime_type: type,
    file_size: size,
  });
});

router.get('/media-file/:name', (req: AuthedRequest, res) => {
  res.set('Cache-Control', 'private, no-store');
  if (!r2Enabled()) return res.sendStatus(404);
  const upload = queryOne<Upload>('SELECT * FROM media_uploads WHERE name=? AND ready=1', req.params.name);
  if (!upload) return res.sendStatus(404);
  if (upload.user_id !== req.user?.id && !req.user?.role_meta.isStaff) {
    const path = '/api/media-file/' + upload.name;
    const allowed = readableForumIds(req.user?.role || 'guest');
    if (
      !allowed.length ||
      !queryOne(
        `SELECT 1 FROM media_items m JOIN threads t ON t.id=m.thread_id
      WHERE (m.url=? OR m.secondary_url=? OR m.thumbnail_url=?) AND t.forum_id IN (${allowed.map(() => '?').join(',')})`,
        path,
        path,
        path,
        ...allowed,
      )
    )
      return res.sendStatus(404);
  }
  return res.redirect(307, mediaUrl('read', 'files/' + upload.name));
});

export function validAttachments(u: UserSummary, items: any[]) {
  if (items.length > allowance(u).attachments) return false;
  return items.every((item) => {
    if (!item || !['image', 'video', 'before_after', 'embed'].includes(item.media_type) || !item.url) return false;
    if (item.media_type === 'before_after' && !item.secondary_url) return false;
    return [item.url, item.secondary_url, item.thumbnail_url].every((v, i) => {
      if (!v) return true;
      if (typeof v !== 'string' || v.length > 2048) return false;
      if (v.startsWith('/api/media-file/')) {
        const row = queryOne<Upload>(
          'SELECT * FROM media_uploads WHERE name=? AND ready=1 AND user_id=?',
          v.slice('/api/media-file/'.length),
          u.id,
        );
        return (
          row &&
          (i === 0 && item.media_type === 'video' ? row.type.startsWith('video/') : row.type.startsWith('image/'))
        );
      }
      if (v.startsWith('/uploads/')) return !r2Enabled() && /^\/uploads\/[\w.-]+$/.test(v);
      try {
        const url = new URL(v);
        if (url.protocol !== 'https:' || url.username || url.password || url.origin === mediaOrigin())
          return false;
        return (
          item.media_type !== 'embed' || /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|loom\.com)$/.test(url.hostname)
        );
      } catch {
        return false;
      }
    });
  });
}
export default router;
