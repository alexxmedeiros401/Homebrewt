import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import serverless from 'serverless-http';
import worker from '../media-worker/worker.js';
import { PART_BYTES } from '../shared/media.ts';

if (!process.env.HB_PROTECTION_FIXTURE) {
  test('verified signup, link review, spam controls and private multipart attachments', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'hb-safety-'));
    try {
      const child = spawnSync(process.execPath, ['--import', 'tsx', import.meta.filename], {
        encoding: 'utf8',
        env: {
          ...process.env,
          NETLIFY: '',
          AWS_LAMBDA_FUNCTION_NAME: '',
          INDEXNOW_KEY: '',
          HB_PROTECTION_FIXTURE: dir,
        },
      });
      assert.equal(child.status, 0, child.stderr);
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    }
  });
} else {
  process.chdir(process.env.HB_PROTECTION_FIXTURE);
  const live = process.env.HB_LIVE_R2 === '1';
  const origin = live ? process.env.HB_MEDIA_ORIGIN! : 'https://media.test';
  const secret = live ? process.env.HB_MEDIA_SECRET! : 'test-only';
  Object.assign(process.env, {
    HB_ANALYTICS: '0',
    HB_MEDIA_SECRET: secret,
    HB_MEDIA_ORIGIN: origin,
    HB_TURNSTILE_KEY: 'demo',
    HB_TURNSTILE_SECRET: 'test',
    HB_RESEND_KEY: 'fake',
    CONTEXT: 'production',
  });
  const { initLocalDb, db, queryOne } = await import('../server/lib/db.ts');
  const { seedIfEmpty } = await import('../server/lib/seed.ts');
  const { createApp } = await import('../server/app.ts');
  const { mediaUrl } = await import('../server/lib/media.ts');
  await initLocalDb();
  seedIfEmpty();
  const original = fetch;
  const mockParts: Buffer[] = [];
  let stored: Buffer | undefined;
  const bucket = {
    createMultipartUpload: () => ({ uploadId: 'test-id' }),
    resumeMultipartUpload: () => ({
      uploadPart: (n: number, bytes: ArrayBuffer) => {
        mockParts[n - 1] = Buffer.from(bytes);
        return { partNumber: n, etag: 'fixture' };
      },
      complete: () => {
        stored = Buffer.concat(mockParts);
        return { size: stored.length };
      },
    }),
    head: () => stored && { size: stored.length, httpMetadata: { contentType: 'video/mp4' }, httpEtag: '"test"' },
    get: (_key: string, { range }: any) => ({ body: stored!.subarray(range.offset, range.offset + range.length) }),
    delete: () => {
      stored = undefined;
    },
  };
  let code = '';
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    if (req.url.startsWith(origin + '/')) {
      if (live) return original(req);
      return worker.fetch(req, { MEDIA: bucket, MEDIA_SECRET: secret, ORIGIN: 'https://homebrewt.com' });
    }
    if (req.url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
      return Response.json({
        success: (await req.text()).includes('response=good'),
        action: 'register',
        hostname: 'homebrewt.com',
      });
    }
    if (req.url === 'https://api.resend.com/emails') {
      const msg = await req.json();
      assert.equal(msg.from, 'Homebrewt <verify@homebrewt.com>');
      code = msg.text.match(/\d{6}/)[0];
      return Response.json({ id: 'test' });
    }
    throw Error('Unexpected network request');
  };
  const invoke = serverless(createApp());
  async function call(route: string, body?: any, cookie = '', method = body ? 'POST' : 'GET') {
    const r = await invoke(
      {
        httpMethod: method,
        path: '/api' + route,
        headers: { cookie, 'content-type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        requestContext: {},
      },
      {},
    );
    const first = r.multiValueHeaders?.['set-cookie']?.[0] ?? [r.headers['set-cookie']].flat()[0];
    return {
      status: r.statusCode,
      headers: r.headers,
      cookie: first?.split(';')[0],
      json: () => JSON.parse(r.body),
    };
  }
  const signup = { username: 'GameDev', email: 'dev@example.test', password: 'fixture-pass' };
  assert.equal((await call('/auth/register', signup)).status, 403);
  assert.equal((await call('/auth/register', { ...signup, engine_tags: ['https://example.com'] })).status, 400);
  assert.equal((await call('/auth/verification-code', { ...signup, turnstile: 'bad' })).status, 403);
  assert.equal((await call('/auth/verification-code', { ...signup, turnstile: 'good' })).status, 200);
  assert.ok(code);
  assert.equal((await call('/auth/verification-code', { ...signup, turnstile: 'good' })).status, 429);
  assert.equal((await call('/auth/register', { ...signup, code: '000000' })).status, 403);
  const join = await call('/auth/register', { ...signup, code });
  assert.equal(join.status, 201);
  const member = join.cookie;
  assert.ok(member);
  assert.equal(queryOne('SELECT * FROM email_codes'), null);
  db.exec(
    "INSERT INTO users(username,email,password_hash,role) VALUES ('Staff','staff@example.test','','admin'); INSERT INTO sessions(token,user_id,expires_at) VALUES ('staff',2,datetime('now','+1 day'))",
  );
  const staff = 'hb_session=staff';
  const forum_id = queryOne('SELECT id FROM forums WHERE slug=?', 'steam-marketing')!.id;
  const thread = { forum_id, title: 'A new question', content: 'Have you tried https://example.com/game?' };
  assert.equal(
    (await call('/conversations', { recipient: 'Staff', title: 'Hello', content: 'Message' }, member)).status,
    403,
  );
  assert.equal((await call('/threads', thread, member)).status, 202);
  assert.equal(queryOne('SELECT id FROM threads'), null);
  assert.equal((await call('/threads', thread, member)).status, 429);
  assert.equal((await call('/threads', { ...thread, content: 'A different question.' }, member)).status, 429);
  assert.equal((await call('/admin/held/1', { decision: 'approve' }, member)).status, 403);
  assert.equal((await call('/admin/held/1', { decision: 'approve' }, staff)).status, 201);
  assert.equal(queryOne('SELECT user_id FROM posts')!.user_id, 1);
  assert.equal((await call('/admin/held/1', { decision: 'approve' }, staff)).status, 404);
  db.exec("DELETE FROM forum_limits WHERE scope LIKE 'publish:%'");
  assert.equal((await call('/threads/1/posts', { content: 'Try www.example.org instead' }, member)).status, 202);
  assert.equal((await call('/admin/held/2', { decision: 'reject' }, staff)).status, 200);
  assert.equal(queryOne('SELECT count(*) AS n FROM posts')!.n, 1);
  assert.equal((await call('/media-upload', { type: 'video/mp4', size: 16 * 1048576 }, member)).status, 413);
  const bytes = Buffer.alloc(PART_BYTES + 1600);
  bytes.write('ftypisom', 4);
  const init = await call('/media-upload', { type: 'video/mp4', size: bytes.length }, member);
  assert.equal(init.status, 200);
  const { name, partUrl } = init.json();
  const key = 'files/' + name;
  try {
    assert.equal((await fetch(origin + '/read/' + key)).status, 403);
    const pre = await fetch(partUrl, { method: 'OPTIONS', headers: { origin: 'https://homebrewt.com' } });
    assert.equal(pre.headers.get('access-control-allow-origin'), 'https://homebrewt.com');
    const send = (part: number, body: Buffer) =>
      fetch(partUrl + '&part=' + part, {
        method: 'PUT',
        headers: { origin: 'https://homebrewt.com', 'content-length': String(body.length) },
        body,
      });
    assert.equal((await send(1, Buffer.alloc(20))).status, 413);
    assert.equal((await send(1, Buffer.alloc(PART_BYTES))).status, 415);
    const parts = [];
    for (let i = 0; i < 2; i++) {
      const r = await send(i + 1, bytes.subarray(i * PART_BYTES, (i + 1) * PART_BYTES));
      assert.equal(r.status, 200);
      parts.push(await r.json());
    }
    const finish = '/media-upload/' + name + '/finish';
    assert.equal((await call(finish, { parts }, staff)).status, 404);
    const ready = await call(finish, { parts }, member);
    assert.equal(ready.status, 200);
    const attachment = ready.json(),
      url = attachment.url.slice(4);
    assert.equal((await call(url)).status, 404);
    const redirect = await call(url, undefined, member);
    assert.equal(redirect.status, 307);
    const response = await fetch(redirect.headers.location, { headers: { range: 'bytes=2-19' } });
    assert.equal(response.status, 206);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes.subarray(2, 20));
    const post = { ...thread, content: 'Look at this video.', media: [attachment] };
    assert.equal((await call('/threads', post, staff)).status, 400);
    db.exec("DELETE FROM forum_limits WHERE scope LIKE 'publish:%'");
    assert.equal((await call('/threads', post, member)).status, 201);
    assert.equal((await call(url)).status, 307);
    db.prepare("UPDATE forums SET min_role_read='jr_vip' WHERE id=?").run(forum_id);
    assert.equal((await call(url)).status, 404);
  } finally {
    await fetch(mediaUrl('remove', key), { method: 'DELETE' });
    assert.equal((await fetch(mediaUrl('read', key), { method: 'HEAD' })).status, 404);
  }
}
