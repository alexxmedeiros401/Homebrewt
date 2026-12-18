import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { getStore, setEnvironmentContext } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';

if (process.env.HB_EMPTY_FIXTURE) {
  process.chdir(process.env.HB_EMPTY_FIXTURE);
  const { initLocalDb, db } = await import('../server/lib/db.ts');
  const { seedIfEmpty } = await import('../server/lib/seed.ts');
  await initLocalDb();
  seedIfEmpty();
  seedIfEmpty();
  for (const table of ['threads', 'posts', 'profile_posts', 'users']) {
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM ' + table).get()?.n, 0);
  }
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
} else {
  test('the production handler serves an empty forum and saves the first real thread', async () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'hb-empty-'));
    const server = new BlobsServer({ directory, token: 'fixture' });
    const { port } = await server.start();
    try {
      const child = spawnSync(process.execPath, ['--import', 'tsx', import.meta.filename], {
        encoding: 'utf8',
        env: { ...process.env, NETLIFY: '', AWS_LAMBDA_FUNCTION_NAME: '', HB_EMPTY_FIXTURE: directory },
      });
      assert.equal(child.status, 0, child.stderr);
      const endpoint = 'http://127.0.0.1:' + port;
      setEnvironmentContext({ siteID: 'fixture', token: 'fixture', edgeURL: endpoint, uncachedEdgeURL: endpoint });
      process.env.NETLIFY = 'true';
      process.env.HB_ANALYTICS = '0';
      const { default: handler } = await import('../netlify/functions/api.ts');
      const { loadNetlifyDb } = await import('../server/lib/db.ts');
      const store = getStore({ name: 'homebrewt-db', consistency: 'strong' });
      const key = 'homebrewt-v1.sqlite';
      await assert.rejects(loadNetlifyDb, /snapshot unavailable/);
      assert.equal(await store.get(key), null);
      const initial = readFileSync(path.join(directory, 'data/homebrewt.db'));
      await store.set(key, new Uint8Array(initial).buffer);

      let cookie = '';
      const call = (url: string, body?: object) => handler(new Request('https://homebrewt.com' + url, {
        method: body ? 'POST' : 'GET',
        headers: { cookie, 'content-type': 'application/json', 'user-agent': 'Twitterbot/1.0' },
        body: JSON.stringify(body),
      }), { ip: '127.0.0.1' });
      for (const url of ['/', '/start', '/boards/social-media']) {
        const page = await call(url);
        assert.equal(page.status, 200);
        const html = await page.text();
        assert.match(html, /twitter:card" content="summary_large_image"/);
        assert.match(html, /twitter:image" content="https:\/\/homebrewt\.com\/brand\/homebrewt-social-v1\.png"/);
        assert.doesNotMatch(html, /\/api\/og\.svg|HEXBREW/);
      }
      const guide = await call('/guides/vibe-coding-games-complete-playbook');
      assert.equal(guide.status, 200);
      assert.doesNotMatch(await guide.text(), /FounderAlex|ShaderWarden|NeuralForge/);
      assert.deepEqual((await (await call('/api/members')).json()).members, []);
      const forums = await (await call('/api/forums')).json();
      assert.equal(forums.stats.threads, 0);
      assert.equal(forums.stats.posts, 0);
      assert.deepEqual(forums.profile_posts, []);
      const forum = forums.categories.flatMap(c => c.forums).find(f => f.slug === 'steam-marketing');
      const join = await call('/api/auth/register', {
        username: 'TestAuthor', email: 'writer@example.test', password: 'test-only-password',
      });
      assert.equal(join.status, 201);
      cookie = join.headers.get('set-cookie')!.split(';')[0];
      const posted = await call('/api/threads', {
        forum_id: forum.id, title: 'A first question', content: 'How do you plan a devlog?',
        tags: ['Social media', 'YouTube'],
      });
      assert.equal(posted.status, 201, await posted.text());
      const saved = await store.get(key, { type: 'arrayBuffer' });
      const sql = await (await import('sql.js')).default();
      const snapshot = new sql.Database(new Uint8Array(saved!));
      assert.deepEqual(snapshot.exec('SELECT title FROM threads')[0].values, [['A first question']]);
      snapshot.close();
      cookie = '';
      const feed = await (await call('/api/discussions?home=1')).json();
      assert.equal(feed.threads.length, 1);
      assert.deepEqual(feed.threads[0].tags, ['Social media', 'YouTube']);
    } finally {
      await server.stop();
      rmSync(directory, { recursive: true, force: true });
    }
  });
}
