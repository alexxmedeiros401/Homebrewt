import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import serverless from 'serverless-http';
import type { Discussion } from '../shared/discussions.ts';

// Use an isolated process so the SQLite file is closed before removal on Windows.
if (!process.env.HB_TREND_FIXTURE) {
  test('Trending ranks recent engagement before pagination and respects forum access', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'homebrewt-trends-'));
    try {
      const result = spawnSync(process.execPath, ['--import', 'tsx', import.meta.filename], {
        encoding: 'utf8',
        env: { ...process.env, NETLIFY: '', AWS_LAMBDA_FUNCTION_NAME: '', HB_TREND_FIXTURE: dir },
      });
      assert.equal(result.status, 0, result.stderr);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
} else {
  process.chdir(process.env.HB_TREND_FIXTURE);
  const { db, initLocalDb, initSchema } = await import('../server/lib/db.ts');
  const { createApp } = await import('../server/app.ts');
  await initLocalDb();
  initSchema();
  const invoke = serverless(createApp());
  async function get(url: string) {
    const [pathname, search] = url.split('?');
    const result = await invoke(
      {
        httpMethod: 'GET',
        path: pathname,
        headers: {},
        requestContext: {},
        queryStringParameters: Object.fromEntries(new URLSearchParams(search)),
      },
      {},
    );
    assert.equal(result.statusCode, 200, result.body);
    return result.body;
  }
  async function feed(query = ''): Promise<{ threads: Discussion[]; more: boolean; fallback?: boolean }> {
    return JSON.parse(await get('/api/discussions?order=trending' + query));
  }
  const ids = (data: { threads: { id: number }[] }) => data.threads.map((t) => t.id);

  db.exec(`
    INSERT INTO users (id, username, email, password_hash) VALUES
      (1,'Author','author@example.org',''), (2,'Alice','a@example.org',''),
      (3,'Blair','b@example.org',''), (4,'Cam','c@example.org','');
    INSERT INTO categories (id,name,slug,min_role_read) VALUES
      (1,'Public','public','guest'),(2,'Members','members','member');
    INSERT INTO forums (id,category_id,name,slug,min_role_read,is_marketplace) VALUES
      (1,1,'Unity','unity','guest',0),(2,2,'Private','private','guest',0),
      (3,1,'Hidden','hidden','guest',1),(4,1,'Other','other','member',0);
  `);
  function thread(id: number, forum = 1) {
    db.prepare(
      `INSERT INTO threads (id,forum_id,user_id,slug,title,created_at,last_post_at)
      VALUES (?,?,1,?,?,datetime('now','-60 days'),datetime('now','-60 days'))`,
    ).run(id, forum, 'topic-' + id, 'Discussion ' + id);
    return post(id, 1, 1, '-60 days');
  }
  function post(id: number, number: number, user: number, age: string) {
    return db
      .prepare(
        `INSERT INTO posts (thread_id,post_number,user_id,content,created_at)
        VALUES (?,?,?,'Content',datetime('now',?))`,
      )
      .run(id, number, user, age).lastInsertRowid;
  }
  function react(postId: number, user: number, age = '-1 hour') {
    db.prepare("INSERT INTO reactions (post_id,user_id,created_at) VALUES (?,?,datetime('now',?))").run(
      postId,
      user,
      age,
    );
  }
  // A popular archive thread, a self-bump, and an unanswered new thread are not trending.
  const archive = thread(1);
  db.exec(
    'UPDATE threads SET view_count=999999, reply_count=1000, reaction_count=500, is_pinned=1 WHERE id=1',
  );
  react(archive, 2, '-25 hours');
  react(archive, 3, '-8 days');
  react(archive, 4, '-31 days');
  post(1, 2, 1, '-10 minutes');
  thread(2);
  db.exec("UPDATE threads SET last_post_at=datetime('now'), created_at=datetime('now') WHERE id=2");
  db.exec("UPDATE posts SET created_at=datetime('now') WHERE thread_id=2");
  for (const forum of [2, 3, 4]) react(thread(forum + 10, forum), 2);
  assert.deepEqual(ids(await feed()), []);
  const quiet = await feed('&home=1');
  assert.equal(quiet.fallback, true);
  assert.deepEqual(ids(quiet), [2, 1]);
  assert.deepEqual(ids(await feed('&window=7d')), [1]);
  assert.equal((await feed('&window=30d')).threads[0].recent_reactors, 2);
  assert.deepEqual(ids(await feed('&window=invalid')), []);

  const original = thread(3);
  const reply = post(3, 2, 2, '-23 hours');
  post(3, 3, 2, '-22 hours');
  react(original, 3);
  react(reply, 3);
  react(reply, 2);
  react(reply, 1);
  const revived = thread(4);
  react(revived, 2);
  react(revived, 3);
  thread(5);
  post(5, 2, 3, '-10 minutes');
  thread(6);
  post(6, 2, 2, '-4 hours');
  const ranked = await feed();
  assert.deepEqual(ids(ranked), [3, 5, 6, 4]);
  assert.deepEqual(
    ranked.threads.map((t) => [t.recent_repliers, t.recent_reactors]),
    [
      [1, 1],
      [1, 0],
      [1, 0],
      [0, 2],
    ],
  );
  assert.deepEqual(ids(JSON.parse(await get('/api/whats-new?tab=trending'))), ids(ranked));
  const html = await get('/?order=trending');
  assert.match(html, /Trending · Last 24 hours/);
  assert.ok(html.indexOf('topic-3') < html.indexOf('topic-5'));
  assert.doesNotMatch(html, /topic-(12|13|14)"/);
  const latest = JSON.parse(await get('/api/discussions'));
  assert.equal(latest.threads[0].id, 2);
  assert.ok(latest.threads.every((t: Discussion) => t.recent_reactors === undefined));
  for (let i = 100; i < 180; i++) react(thread(i), 4, '-6 hours');
  const first = await feed();
  const second = await feed('&offset=80');
  const home = await feed('&home=1');
  assert.deepEqual(ids(home), ids(first).slice(0, 10));
  assert.equal(home.more, true);
  const combined = await get('/');
  assert.equal(combined.match(/<article /g)?.length, 10);
  assert.ok(combined.indexOf('Latest.') < combined.indexOf('Forums.'));
  assert.match(combined, /AI Coding Tools/);
  assert.doesNotMatch(await get('/?order=following'), /<article /);
  assert.doesNotMatch(await get('/?platform=Browser'), /href="\/boards\/steam/);
  assert.equal(first.more, true);
  assert.equal(second.more, false);
  assert.equal(new Set([...ids(first), ...ids(second)]).size, 84);
  assert.deepEqual(ids(first).slice(0, 4), [3, 5, 6, 4]);
}
