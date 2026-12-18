// Run after npm run build with PLAYWRIGHT_CORE pointing to playwright-core.
// The site, user, database and Blobs are local fixtures. An optional public
// MP4 can replace the bundled sample for a playback regression check.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { getStore, setEnvironmentContext } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';

if (process.env.HB_MEDIA_FIXTURE) {
  process.chdir(process.env.HB_MEDIA_FIXTURE);
  const { db, initLocalDb } = await import('../server/lib/db.ts');
  const { seedIfEmpty } = await import('../server/lib/seed.ts');
  await initLocalDb();
  seedIfEmpty(false, { examples: true });
  const clip = db.prepare("SELECT * FROM media_items WHERE media_type='video' ORDER BY id LIMIT 1").get()!;
  db.prepare("UPDATE media_items SET url='/uploads/clip.mp4', thumbnail_url=NULL WHERE id=?").run(clip.id);
  db.prepare("INSERT INTO sessions(token,user_id,expires_at) VALUES(?,?,datetime('now','+1 day'))").run(
    '1'.repeat(64),
    clip.user_id,
  );
  const thread = db.prepare('SELECT slug FROM threads WHERE id=?').get(clip.thread_id)!;
  const author = db.prepare('SELECT username FROM users WHERE id=?').get(clip.user_id)!;
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
  console.log(JSON.stringify({ ...thread, ...author, id: clip.id }));
} else {
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE || 'playwright-core');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  // Only the optional R2 probe sends temporary private attachments to the Worker.
  const probe =
    process.env.HB_LIVE_R2 === '1'
      ? { origin: process.env.HB_MEDIA_ORIGIN!, secret: process.env.HB_MEDIA_SECRET! }
      : null;
  delete process.env.HB_MEDIA_ORIGIN;
  delete process.env.HB_MEDIA_SECRET;
  const root = mkdtempSync(path.join(tmpdir(), 'hb-mobile-'));
  const blobs = new BlobsServer({ directory: root, token: 'fixture' });
  try {
    const child = spawnSync(process.execPath, ['--import', 'tsx', import.meta.filename], {
      encoding: 'utf8',
      env: { ...process.env, NETLIFY: '', AWS_LAMBDA_FUNCTION_NAME: '', HB_MEDIA_FIXTURE: root },
    });
    assert.equal(child.status, 0, child.stderr);
    const { slug, username, id } = JSON.parse(child.stdout.trim().split('\n').pop()!);
    const bytes = process.env.HB_SAMPLE_MP4
      ? Buffer.from(await (await fetch(process.env.HB_SAMPLE_MP4, { headers: { DNT: '1' } })).arrayBuffer())
      : readFileSync('public/uploads/seed/mecha-combat-clip.mp4');
    const { port } = await blobs.start();
    const base = 'http://127.0.0.1:' + port,
      origin = probe ? 'https://homebrewt.com' : 'https://homebrewt.test';
    setEnvironmentContext({
      siteID: 'example',
      token: 'fixture',
      edgeURL: base,
      uncachedEdgeURL: base,
      apiURL: base,
    });
    Object.assign(process.env, { NETLIFY: 'true', HB_ANALYTICS: '0', HOMEBREWT_ORIGIN: origin });
    await getStore({ name: 'homebrewt-db', consistency: 'strong' }).set(
      'homebrewt-v1.sqlite',
      new Uint8Array(readFileSync(path.join(root, 'data/homebrewt.db'))).buffer,
    );
    await getStore({ name: 'homebrewt-uploads', consistency: 'strong' }).set(
      'clip.mp4',
      Uint8Array.from(bytes).buffer,
      { metadata: { contentType: 'video/mp4' } },
    );
    const { default: api } = await import('../netlify/functions/api.ts');
    const invoke = (route: string, options: RequestInit = {}) =>
      api(new Request(origin + route, options), { ip: '127.0.0.1' });
    const cookie = 'hb_session=' + '1'.repeat(64);
    for (const [range, start, end] of [
      ['0-1', 0, 1],
      ['1024-', 1024, bytes.length - 1],
      ['-64', bytes.length - 64, bytes.length - 1],
    ] as const) {
      const r = await invoke('/uploads/clip.mp4', { headers: { range: 'bytes=' + range } });
      assert.equal(r.status, 206);
      assert.equal(r.headers.get('content-range'), 'bytes ' + start + '-' + end + '/' + bytes.length);
      assert.deepEqual(Buffer.from(await r.arrayBuffer()), bytes.subarray(start, end + 1));
    }
    assert.equal(
      (await invoke('/uploads/clip.mp4', { headers: { range: 'bytes=' + bytes.length + '-' } })).status,
      416,
    );
    for (const auth of ['', cookie]) {
      const result = await invoke('/api/auth/avatar', {
        method: 'PATCH',
        headers: { cookie: auth, 'content-type': 'application/json' },
        body: '{"pixels":"invalid"}',
      });
      assert.equal(result.status, auth ? 400 : 401);
    }
    console.log('Range, invalid input and authentication checks passed', bytes.length);
    const p = await browser.newPage({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
      serviceWorkers: 'block',
    });
    p.setDefaultTimeout(8000);
    const errors: string[] = [];
    p.on('pageerror', (e: Error) => errors.push(e.message));
    await p
      .context()
      .addCookies([{ url: origin, name: 'hb_session', value: '1'.repeat(64), httpOnly: true, secure: true }]);
    let videoLoads = 0;
    await p.route('**/*', async (r: any) => {
      const req = r.request(),
        url = new URL(req.url());
      if (probe && url.origin === probe.origin) return r.continue();
      if (url.origin !== origin) return r.abort();
      const route = url.pathname;
      try {
        if (route.startsWith('/api/') || (route.startsWith('/uploads/') && !route.startsWith('/uploads/seed/'))) {
          if (route === '/uploads/clip.mp4') videoLoads++;
          const response = await invoke(route + url.search, {
            method: req.method(),
            headers: await req.allHeaders(),
            body: req.postDataBuffer() || undefined,
          });
          if (response.status >= 500) errors.push(route + ' ' + response.status);
          return await r.fulfill({
            status: response.status,
            headers: Object.fromEntries(response.headers),
            body: Buffer.from(await response.arrayBuffer()),
          });
        }
        const file = path.join('dist', req.resourceType() === 'document' ? 'index.html' : route);
        return await (existsSync(file) ? r.fulfill({ path: file }) : r.abort());
      } catch (e) {
        errors.push(String(e));
        await r.abort().catch(() => {});
      }
    });
    await p.goto(origin + '/settings');
    const file = p.locator('input[type=file][aria-label="Profile picture file"]');
    await file.setInputFiles('public/uploads/seed/isometric-mecha-devlog.jpg');
    await p.getByRole('button', { name: 'Save picture' }).tap();
    await p.getByRole('button', { name: 'Change picture' }).waitFor();
    await p.goto(origin + '/u/' + username);
    const pic = p.locator('.forum-avatar img').first();
    await pic.scrollIntoViewIfNeeded();
    await p.waitForFunction(() => document.querySelector<HTMLImageElement>('.forum-avatar img')?.naturalWidth === 160);
    assert.equal(await pic.evaluate((img: HTMLImageElement) => img.naturalWidth), 160);
    const previous = await pic.getAttribute('src');
    await p.goto(origin + '/settings');
    await file.setInputFiles('public/uploads/seed/mesh-after-pbr.jpg');
    await p.getByRole('button', { name: 'Save picture' }).tap();
    await p.getByRole('button', { name: 'Change picture' }).waitFor();
    const src = await p.locator('fieldset .forum-avatar img').getAttribute('src');
    assert.notEqual(previous, src);
    assert.equal((await invoke(previous)).status, 404);
    await p.goto(origin + '/t/' + slug);
    const inline = p.locator('video[data-inline-clip="' + id + '"]');
    await inline.waitFor();
    assert.equal(videoLoads, 0);
    const inlineBox = await inline.boundingBox();
    assert.ok(inlineBox.x >= 0 && inlineBox.x + inlineBox.width <= 375 && inlineBox.width > 260);
    assert.equal(await p.locator('article .forum-avatar img').first().getAttribute('src'), src);
    await p.getByRole('button', { name: 'Play video', exact: true }).first().tap();
    await p.waitForFunction(() => document.querySelector('video[data-inline-clip]')!.currentTime > 0.2);
    await inline.evaluate((v: HTMLVideoElement) => {
      v.pause();
      v.currentTime = 1.5;
    });
    await inline.locator('../..').getByRole('button', { name: 'Expand', exact: true }).tap();
    await p.waitForFunction(() => document.querySelector<HTMLVideoElement>('dialog video')?.currentTime! > 1.5);
    await p.locator('dialog video').evaluate((v: HTMLVideoElement) => {
      v.pause();
      v.currentTime = 2;
    });
    await p.getByLabel('Playback speed').selectOption('1.5');
    assert.equal(await p.locator('dialog video').evaluate((v: HTMLVideoElement) => v.playbackRate), 1.5);
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [844, 390],
      [568, 320],
      [375, 812],
    ]) {
      await p.setViewportSize({ width, height });
      const bounds = await p.locator('dialog video').boundingBox();
      const close = await p.getByLabel('Close viewer').boundingBox();
      console.log(width, height, bounds, close);
      assert.ok(
        bounds.width >= width - 2 &&
          bounds.height >= 150 &&
          bounds.y >= 0 &&
          bounds.y + bounds.height <= height + 1,
      );
      assert.ok(close.x + close.width <= width + 1 && close.y + close.height <= bounds.y + 1);
    }
    await p.getByLabel('Close viewer').tap();
    assert.equal(
      await inline.evaluate((v: HTMLVideoElement) => v.paused && Math.abs(v.currentTime - 2) < 0.1),
      true,
    );
    await p.goto(origin + '/settings');
    await p.getByRole('button', { name: 'Remove', exact: true }).tap();
    await p.getByRole('button', { name: 'Confirm removal' }).tap();
    await p.getByRole('button', { name: 'Choose picture' }).waitFor();
    assert.equal((await invoke(src)).status, 404);
    await p.waitForLoadState('networkidle');
    if (probe) {
      process.env.HB_MEDIA_ORIGIN = probe.origin;
      process.env.HB_MEDIA_SECRET = probe.secret;
      const { queryAll } = await import('../server/lib/db.ts');
      const { mediaUrl } = await import('../server/lib/media.ts');
      try {
        await p.goto(origin + '/t/' + slug);
        await p.getByRole('button', { name: /Pics \/ Video/ }).tap();
        await p
          .locator('input[type=file]')
          .first()
          .setInputFiles(['public/uploads/seed/mecha-combat-clip.mp4', 'public/uploads/seed/mesh-after-pbr.jpg']);
        await p.locator('[title="Remove attachment"]').nth(1).waitFor({ timeout: 35000 });
        await p.waitForLoadState('networkidle');
        const files = queryAll('SELECT name,type FROM media_uploads WHERE ready=1');
        assert.equal(files.length, 3, 'Expected a clip, generated poster and image');
        const video = files.find((f) => f.type === 'video/mp4')!;
        const response = await invoke('/api/media-file/' + video.name, { headers: { cookie } });
        assert.equal(response.status, 307);
        assert.equal(
          (await fetch(response.headers.get('location')!, { headers: { range: 'bytes=0-1' } })).status,
          206,
        );
        console.log('Mobile direct R2 upload, poster, image and video seek passed.');
      } finally {
        for (const f of queryAll('SELECT name FROM media_uploads WHERE ready=1')) {
          const key = 'files/' + f.name;
          assert.ok((await fetch(mediaUrl('remove', key), { method: 'DELETE' })).ok);
        }
      }
    }
    await p.goto('about:blank');
    await p.unrouteAll({ behavior: 'wait' });
    await p.close();
    assert.deepEqual(errors, []);
    console.log('Avatar save, public profile, thread, playback, seeking, rotation and removal passed.');
  } finally {
    await browser.close();
    await blobs.stop();
    rmSync(root, { recursive: true, force: true });
  }
}
