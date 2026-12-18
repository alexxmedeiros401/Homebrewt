import { randomUUID } from 'node:crypto';
import { mediaCall, mediaOrigin, r2Enabled } from './media.ts';
import { unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { getStore } from '@netlify/blobs';
import { AVATAR_SIZE } from '../../shared/avatar.ts';
import { db, IS_NETLIFY, saveNetlifyDbIfDirty, UPLOADS_DIR } from './db.ts';

function chunk(name: string, data: Buffer) {
  const result = Buffer.alloc(12 + data.length);
  result.writeUInt32BE(data.length);
  result.write(name, 4, 'ascii');
  data.copy(result, 8);
  result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4);
  return result;
}

// Construct a fixed-size RGBA PNG from pixels only. Never store arbitrary file
// headers, metadata or an external URL supplied by the member.
export function avatarPng(input: unknown): Buffer | null {
  const stride = AVATAR_SIZE * 4;
  const bytes = stride * AVATAR_SIZE;
  if (typeof input !== 'string' || input.length !== Math.ceil(bytes / 3) * 4) return null;
  const rgba = Buffer.from(input, 'base64');
  if (rgba.length !== bytes || rgba.toString('base64') !== input) return null;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(AVATAR_SIZE);
  header.writeUInt32BE(AVATAR_SIZE, 4);
  header[8] = 8;
  header[9] = 6;
  const rows = Buffer.alloc(bytes + AVATAR_SIZE); // Filter byte 0 before each row.
  for (let y = 0; y < AVATAR_SIZE; y++) {
    rgba.copy(rows, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

export async function changeAvatar(id: number, previous: string | null, png: Buffer | null) {
  const store = IS_NETLIFY ? getStore({ name: 'homebrewt-uploads', consistency: 'strong' }) : null;
  const key = `avatar-${id}-${randomUUID()}.png`;
  if (png) {
    if (r2Enabled()) await mediaCall('avatar','avatars/'+key,{},'PUT',Uint8Array.from(png));
    else if (store) await store.set(key, Uint8Array.from(png).buffer, { metadata: { contentType: 'image/png' } });
    else await writeFile(path.join(UPLOADS_DIR, key), png);
  }
  const url = png ? (r2Enabled() ? mediaOrigin()+'/avatars/' : '/uploads/') + key : null;
  db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(url, id);
  // Keep the prior file until the snapshot has been committed.
  if (store) await saveNetlifyDbIfDirty();
  if (r2Enabled() && previous?.startsWith(mediaOrigin()+'/avatars/avatar-'+id+'-') &&
      /^avatar-\d+-[a-f0-9-]{36}\.png$/.test(path.basename(previous))) {
    await mediaCall('remove','avatars/'+path.basename(previous),{},'DELETE')
      .catch(()=>console.warn('Could not remove previous R2 avatar'));
  }
  if (previous?.startsWith('/uploads/avatar-' + id + '-') && /^\/uploads\/avatar-\d+-[a-f0-9-]{36}\.png$/.test(previous)) {
    const oldKey = path.basename(previous);
    try {
      if (store) await store.delete(oldKey);
      else await unlink(path.join(UPLOADS_DIR, oldKey));
    } catch {
      console.warn('Could not clean up superseded profile picture');
    }
  }
  return url;
}
