import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import serverless from 'serverless-http';

// Run SQLite in a separate process so Windows releases the database before cleanup.
if (process.env.HB_PRELAUNCH_FIXTURE) {
  process.chdir(process.env.HB_PRELAUNCH_FIXTURE);
  const { initLocalDb, queryOne, queryAll, setSetting } = await import('../server/lib/db.ts');
  const { seedIfEmpty } = await import('../server/lib/seed.ts');
  const { createApp } = await import('../server/app.ts');
  await initLocalDb();
  seedIfEmpty(false, { examples: true });
  const invoke = serverless(createApp());
  async function check(route: string, expected = 200, method = 'GET') {
    const [pathname, q] = route.split('?');
    const response = await invoke(
      {
        httpMethod: method,
        path: '/api/' + pathname,
        headers: {},
        queryStringParameters: Object.fromEntries(new URLSearchParams(q)),
        requestContext: {},
      },
      {},
    );
    assert.equal(response.statusCode, expected, route);
    const payload = JSON.parse(response.body);
    JSON.stringify(payload, (key, value) => {
      if (key !== 'query' && typeof value === 'string') {
        assert.doesNotMatch(value, /marketplace|mkt-|Founding Seller|pre-launch vault/i, route);
      }
      return value;
    });
    assert.doesNotMatch(response.body, /staged_listings/);
    return payload;
  }
  const { classify, topics } = await import('../src/lib/directory.ts');
  const active = await check('forums');
  const feed = await check('discussions');
  assert.equal(feed.threads.length, 20);
  assert.equal(new Set(feed.threads.map((t: any) => t.id)).size, 20);
  assert.equal(
    feed.threads.some((t: any) => /vip|vault/.test(t.forum_slug)),
    false,
  );
  assert.ok(
    feed.threads.every((t: any, i: number) => !i || t.last_post_at <= feed.threads[i - 1].last_post_at),
  );
  assert.ok(feed.threads.some((t: any) => t.first_id && t.media.length > 0 && t.latest_author));
  assert.ok(feed.threads.map(classify).every((t: any) => t.topic));
  assert.equal((await check('discussions?offset=20')).threads.length, 0);
  assert.equal(topics.length, 122);
  const publicSlugs = active.categories.flatMap((c: any) => c.forums)
    .filter((f: any) => f.can_read && !f.is_marketplace).map((f: any) => f.slug);
  for (const board of topics) assert.ok(publicSlugs.includes(board.forum), board.name);
  const home = await check('discussions?home=1&order=trending');
  assert.ok(home.threads.length > 0 && home.threads.length <= 10);
  assert.ok(home.counts.steam > 0 && home.counts.godot > 0);
  const browser = await check('discussions?home=1&platform=Browser');
  assert.equal(browser.counts.steam, undefined);
  assert.ok(browser.threads.every((t: any) => !classify(t).channels.includes('steam')));
  assert.ok(browser.counts.gpu > 0);
  const rankedBrowser = (await check('discussions?order=trending')).threads
    .filter((t: any) => classify(t).platforms.includes('Browser')).slice(0, 10);
  assert.deepEqual(browser.threads.map((t: any) => t.id), rankedBrowser.map((t: any) => t.id));
  await check('discussions?home=1&order=following', 401);
  const { createSession, SESSION_COOKIE } = await import('../server/lib/auth.ts');
  const member = queryOne<{ id: number }>("SELECT id FROM users WHERE role = 'member' LIMIT 1")!;
  const cookie = SESSION_COOKIE + '=' + createSession(member.id);
  async function memberCall(path: string, body?: object) {
    const response = await invoke(
      {
        httpMethod: body ? 'POST' : 'GET',
        path: '/api/' + path,
        headers: { cookie, 'content-type': 'application/json' },
        body: body ? JSON.stringify(body) : null,
        requestContext: {},
        queryStringParameters: {},
      },
      {},
    );
    assert.ok(response.statusCode < 300, path + ' returned ' + response.statusCode);
    return JSON.parse(response.body);
  }
  const target = queryOne<{ id: number }>("SELECT id FROM forums WHERE slug='unity'")!;
  const posted = await memberCall('threads', {
    forum_id: target.id,
    engine: 'Unity',
    tags: ['Save systems & state', 'Mobile', 'Computer', 'Homebrew Arcade'],
    title: 'Portable saves',
    content: 'How can I keep my save on both devices?',
  });
  await memberCall('posts/' + posted.post_id + '/bookmark', {});
  const mine = (await memberCall('discussions')).threads.find((t: any) => t.id === posted.id);
  const entry = classify(mine);
  assert.equal(entry.topic?.id, 'save');
  assert.deepEqual(entry.platforms, ['Mobile', 'Computer']);
  assert.ok(entry.channels.includes('arcade') && entry.channels.includes('unity'));
  assert.equal(mine.saved, true);
  assert.equal((await check('discussions')).threads.find((t: any) => t.id === posted.id).saved, false);
  assert.equal(active.categories.length, 6);
  assert.equal(active.categories.flatMap((c: any) => c.forums).length, 22);
  for (const route of [
    'auth/me',
    'whats-new',
    'media',
    'blueprints',
    'members',
    'tools',
    'users/FounderAlex',
    'users/ShaderWarden',
    'forums/announcements',
    'threads/1',
  ])
    await check(route);
  assert.equal((await check('search?q=marketplace')).threads.length, 0);
  assert.ok((await check('search?q=Godot')).threads.length);
  const hidden = queryAll<{ slug: string }>('SELECT slug FROM forums WHERE is_marketplace = 1');
  assert.equal(hidden.length, 5);
  assert.ok(queryOne('SELECT id FROM marketplace_listings'));
  setSetting('marketplace_live', 'true');
  assert.equal((await check('forums')).marketplace_live, false);
  for (const board of hidden) await check('forums/' + board.slug, 404);
  for (const route of ['marketplace/status', 'marketplace/listings']) await check(route, 404);
  await check('marketplace/waitlist', 404, 'POST');
  await check('admin/marketplace/1', 404, 'PATCH');
} else {
  test('unreleased marketplace stays private without removing forum or listing data', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'homebrewt-visibility-'));
    try {
      const runner = spawnSync(process.execPath, ['--import', 'tsx', import.meta.filename], {
        encoding: 'utf8',
        env: { ...process.env, NETLIFY: '', AWS_LAMBDA_FUNCTION_NAME: '', HB_PRELAUNCH_FIXTURE: dir },
      });
      assert.equal(runner.status, 0, runner.stderr);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
