import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import serverless from 'serverless-http';

if (!process.env.HB_TRANSLATE_FIXTURE) {
  test('Global translation API: DB cache, code-block preservation, permissions, and rate limits', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'homebrewt-translate-'));
    try {
      const result = spawnSync(process.execPath, ['--import', 'tsx', import.meta.filename], {
        encoding: 'utf8',
        env: { ...process.env, NETLIFY: '', AWS_LAMBDA_FUNCTION_NAME: '', HB_TRANSLATE_FIXTURE: dir },
      });
      assert.equal(result.status, 0, result.stderr || result.stdout);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
} else {
  process.chdir(process.env.HB_TRANSLATE_FIXTURE);
  delete process.env.GEMINI_API_KEY;
  process.env.HOMEBREWT_ORIGIN = 'https://homebrewt.com';

  const { db, initLocalDb, initSchema } = await import('../server/lib/db.ts');
  const { hashPassword, createSession } = await import('../server/lib/auth.ts');
  const { createApp } = await import('../server/app.ts');
  const { resetTranslationRateLimits } = await import('../server/lib/translate.ts');

  await initLocalDb();
  initSchema();

  // Seed a public forum, a restricted Jr. VIP forum, a hidden marketplace forum, users, threads, and posts
  const authorId = Number(
    db
      .prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run('DevOne', 'dev1@example.com', hashPassword('password123'), 'member').lastInsertRowid,
  );
  const vipId = Number(
    db
      .prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run('VipTwo', 'vip2@example.com', hashPassword('password123'), 'jr_vip').lastInsertRowid,
  );
  const adminId = Number(
    db
      .prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)')
      .run('StaffAdmin', 'admin@example.com', hashPassword('password123'), 'admin').lastInsertRowid,
  );

  const pubCat = Number(
    db
      .prepare('INSERT INTO categories (name, slug, min_role_read, is_marketplace) VALUES (?, ?, ?, 0)')
      .run('Public', 'public', 'guest').lastInsertRowid,
  );
  const vipCat = Number(
    db
      .prepare('INSERT INTO categories (name, slug, min_role_read, is_marketplace) VALUES (?, ?, ?, 0)')
      .run('VIP', 'vip', 'jr_vip').lastInsertRowid,
  );
  const mktCat = Number(
    db
      .prepare('INSERT INTO categories (name, slug, min_role_read, is_marketplace) VALUES (?, ?, ?, 1)')
      .run('Marketplace', 'marketplace', 'guest').lastInsertRowid,
  );

  const pubForum = Number(
    db
      .prepare('INSERT INTO forums (category_id, name, slug, min_role_read, is_marketplace) VALUES (?, ?, ?, ?, 0)')
      .run(pubCat, 'Godot', 'godot-bevy-web', 'guest').lastInsertRowid,
  );
  const vipForum = Number(
    db
      .prepare('INSERT INTO forums (category_id, name, slug, min_role_read, is_marketplace) VALUES (?, ?, ?, ?, 0)')
      .run(vipCat, 'VIP Lounge', 'jr-vip-lounge', 'jr_vip').lastInsertRowid,
  );
  const mktForum = Number(
    db
      .prepare('INSERT INTO forums (category_id, name, slug, min_role_read, is_marketplace) VALUES (?, ?, ?, ?, 1)')
      .run(mktCat, 'Services', 'marketplace-services', 'guest').lastInsertRowid,
  );

  const pubThread = Number(
    db
      .prepare('INSERT INTO threads (forum_id, user_id, title, slug) VALUES (?, ?, ?, ?)')
      .run(pubForum, authorId, 'How to run local LLMs in Godot 4', 'local-llms-godot-4').lastInsertRowid,
  );
  const codeSnippet = '```gdscript\nfunc _ready():\n\tprint("Hello Homebrewt")\n```';
  const pubPost = Number(
    db
      .prepare('INSERT INTO posts (thread_id, user_id, post_number, content) VALUES (?, ?, 1, ?)')
      .run(pubThread, authorId, `Here is my GDScript setup:\n\n${codeSnippet}\n\nWorks at 60 FPS!`).lastInsertRowid,
  );
  db.prepare('UPDATE threads SET last_post_id = ? WHERE id = ?').run(pubPost, pubThread);

  const vipThread = Number(
    db
      .prepare('INSERT INTO threads (forum_id, user_id, title, slug) VALUES (?, ?, ?, ?)')
      .run(vipForum, vipId, 'Secret VIP Revenue Blueprint', 'secret-vip-blueprint').lastInsertRowid,
  );
  const vipPost = Number(
    db
      .prepare('INSERT INTO posts (thread_id, user_id, post_number, content) VALUES (?, ?, 1, ?)')
      .run(vipThread, vipId, 'Confidential VIP strategy notes.').lastInsertRowid,
  );

  const mktThread = Number(
    db
      .prepare('INSERT INTO threads (forum_id, user_id, title, slug) VALUES (?, ?, ?, ?)')
      .run(mktForum, authorId, 'Hidden Staged Marketplace Thread', 'hidden-mkt-thread').lastInsertRowid,
  );
  const mktPost = Number(
    db
      .prepare('INSERT INTO posts (thread_id, user_id, post_number, content) VALUES (?, ?, 1, ?)')
      .run(mktThread, authorId, 'Staged listing content that must stay hidden.').lastInsertRowid,
  );

  const vipCookie = `hb_session=${createSession(vipId)}`;
  const adminCookie = `hb_session=${createSession(adminId)}`;

  const invoke = serverless(createApp());
  async function request(url: string, opts?: { method?: string; cookie?: string; body?: object; ip?: string }) {
    const [pathname, search] = url.split('?');
    const result = await invoke(
      {
        httpMethod: opts?.method ?? (opts?.body ? 'POST' : 'GET'),
        path: pathname,
        headers: {
          host: 'homebrewt.com',
          origin: 'https://homebrewt.com',
          cookie: opts?.cookie ?? '',
          'x-forwarded-for': opts?.ip ?? '203.0.113.10',
          'content-type': 'application/json',
        },
        body: opts?.body ? JSON.stringify(opts.body) : undefined,
        requestContext: { identity: { sourceIp: opts?.ip ?? '203.0.113.10' } },
        queryStringParameters: Object.fromEntries(new URLSearchParams(search)),
      },
      {},
    );
    return {
      status: result.statusCode,
      json: () => JSON.parse(result.body),
    };
  }

  // 1. Status when GEMINI_API_KEY is not configured yet
  const statusOff = (await request('/api/translate/status')).json();
  assert.equal(statusOff.enabled, false);
  assert.equal(statusOff.model, 'gemini-3.5-flash-lite');
  assert.ok(statusOff.languages.some((l: any) => l.code === 'es' && l.nativeName === 'Español'));
  assert.ok(statusOff.languages.some((l: any) => l.code === 'ar' && l.dir === 'rtl'));

  const meOff = (await request('/api/auth/me')).json();
  assert.equal(meOff.site.translation_enabled, false);

  // Batch returns configured: false gracefully when API key is missing
  const batchOff = await request('/api/translate/batch', {
    body: { target_lang: 'es', items: [{ entity_type: 'post', entity_id: String(pubPost) }] },
  });
  assert.equal(batchOff.status, 200);
  assert.equal(batchOff.json().configured, false);
  assert.deepEqual(batchOff.json().translations, {});

  // 2. Enable GEMINI_API_KEY and mock the Gemini REST API
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  let geminiCalls = 0;
  let lastGeminiPayload: any[] = [];

  globalThis.fetch = (async (input: any, init: any) => {
    const url = String(input);
    assert.ok(url.includes('generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent'));
    assert.ok(url.includes('key=test-gemini-key'));
    geminiCalls++;
    const reqBody = JSON.parse(String(init.body));
    const items = JSON.parse(reqBody.contents[0].parts[0].text);
    lastGeminiPayload = items;
    const translated = items.map((it: { id: string; text: string }) => {
      // Simulate same-language detection when text already starts with [ALREADY_ES]
      if (it.text.startsWith('[ALREADY_ES]')) {
        return { id: it.id, translated_text: it.text, source_lang: 'es', same_language: true };
      }
      return {
        id: it.id,
        translated_text: `[ES] ${it.text}`,
        source_lang: 'en',
        same_language: false,
      };
    });
    return Response.json({
      candidates: [{ content: { parts: [{ text: JSON.stringify(translated) }] } }],
    });
  }) as typeof fetch;

  assert.equal((await request('/api/translate/status')).json().enabled, true);

  // 3. Batch translate public title, post (with code block), and catalog board name
  const firstCall = await request('/api/translate/batch', {
    body: {
      target_lang: 'es',
      items: [
        { entity_type: 'thread_title', entity_id: String(pubThread) },
        { entity_type: 'post', entity_id: String(pubPost) },
        { entity_type: 'catalog', entity_id: 'board:unity:name' },
        // Unauthorized VIP post + hidden marketplace post + bogus catalog id must be skipped for guest!
        { entity_type: 'post', entity_id: String(vipPost) },
        { entity_type: 'post', entity_id: String(mktPost) },
        { entity_type: 'catalog', entity_id: 'board:does-not-exist:name' },
      ],
    },
  });
  assert.equal(firstCall.status, 200);
  const res1 = firstCall.json();
  assert.equal(res1.configured, true);
  assert.equal(geminiCalls, 1, 'All 3 allowed items should batch into ONE Gemini API call');

  // Verify code block was masked before Gemini saw it AND restored verbatim in output!
  const sentPost = lastGeminiPayload.find((x) => x.id === `post:${pubPost}`);
  assert.ok(sentPost.text.includes('[[HB_CODE_0]]'), 'Code block must be masked before sending to Gemini');
  assert.ok(!sentPost.text.includes('func _ready()'), 'Raw code should not be sent for translation');
  assert.ok(
    res1.translations[`post:${pubPost}`].text.includes(codeSnippet),
    'Code block must be restored byte-for-byte after translation',
  );
  assert.equal(res1.translations[`post:${pubPost}`].cached, false);
  assert.equal(res1.translations[`thread_title:${pubThread}`].text, '[ES] How to run local LLMs in Godot 4');
  assert.equal(res1.translations['catalog:board:unity:name'].text, '[ES] Unity');

  // Verify VIP & marketplace posts were NEVER translated or leaked to guest
  assert.equal(res1.translations[`post:${vipPost}`], undefined);
  assert.equal(res1.translations[`post:${mktPost}`], undefined);
  assert.ok(res1.skipped.includes(`post:${vipPost}`));
  assert.ok(res1.skipped.includes(`post:${mktPost}`));
  assert.ok(res1.skipped.includes('catalog:board:does-not-exist:name'));

  // 4. Second request for identical items hits SQLite DB cache (0 additional Gemini calls!)
  const secondCall = await request('/api/translate/batch', {
    body: {
      target_lang: 'es',
      items: [
        { entity_type: 'thread_title', entity_id: String(pubThread) },
        { entity_type: 'post', entity_id: String(pubPost) },
      ],
    },
  });
  assert.equal(secondCall.status, 200);
  assert.equal(geminiCalls, 1, 'Cached items must not call Gemini again');
  assert.equal(secondCall.json().translations[`post:${pubPost}`].cached, true);

  // 5. Editing the post invalidates its content_hash and fetches a fresh translation
  db.prepare('UPDATE posts SET content = ? WHERE id = ?').run('Updated devlog text!', pubPost);
  const editedCall = await request('/api/translate/batch', {
    body: { target_lang: 'es', items: [{ entity_type: 'post', entity_id: String(pubPost) }] },
  });
  assert.equal(editedCall.status, 200);
  assert.equal(geminiCalls, 2, 'Edited post must re-translate because content_hash changed');
  assert.equal(editedCall.json().translations[`post:${pubPost}`].text, '[ES] Updated devlog text!');

  // 6. Jr. VIP member CAN translate VIP post, but still CANNOT translate hidden marketplace post
  const vipCall = await request('/api/translate/batch', {
    cookie: vipCookie,
    body: {
      target_lang: 'es',
      items: [
        { entity_type: 'post', entity_id: String(vipPost) },
        { entity_type: 'post', entity_id: String(mktPost) },
      ],
    },
  });
  assert.equal(vipCall.status, 200);
  assert.equal(vipCall.json().translations[`post:${vipPost}`].text, '[ES] Confidential VIP strategy notes.');
  assert.equal(vipCall.json().translations[`post:${mktPost}`], undefined);

  // 7. Same-language detection keeps text untouched
  db.prepare('UPDATE posts SET content = ? WHERE id = ?').run('[ALREADY_ES] Hola comunidad!', pubPost);
  const sameLangCall = await request('/api/translate/batch', {
    body: { target_lang: 'es', items: [{ entity_type: 'post', entity_id: String(pubPost) }] },
  });
  assert.equal(sameLangCall.status, 200);
  assert.equal(sameLangCall.json().translations[`post:${pubPost}`].same_language, true);
  assert.equal(sameLangCall.json().translations[`post:${pubPost}`].text, '[ALREADY_ES] Hola comunidad!');

  // 8. Unsupported language rejected with 400
  const badLang = await request('/api/translate/batch', {
    body: { target_lang: 'klingon', items: [{ entity_type: 'post', entity_id: String(pubPost) }] },
  });
  assert.equal(badLang.status, 400);

  // 9. Staff-only stats endpoint enforces role check and returns accurate counts
  const guestStats = await request('/api/translate/stats');
  assert.equal(guestStats.status, 403);
  const memberStats = await request('/api/translate/stats', { cookie: vipCookie });
  assert.equal(memberStats.status, 403);
  const staffStats = await request('/api/translate/stats', { cookie: adminCookie });
  assert.equal(staffStats.status, 200);
  assert.ok(staffStats.json().cached_entries >= 5);
  assert.equal(staffStats.json().enabled, true);

  // 10. Rate limit enforces uncached budget per IP while still allowing cached reads
  resetTranslationRateLimits();
  const spamIp = '198.51.100.77';
  const catalogIds = [
    'board:proprietary-llms:name', 'board:open-llms:name', 'board:agents:name', 'board:orchestrators:name',
    'board:editors:name', 'board:ai-builders:name', 'board:context:name', 'board:mcp:name',
    'board:local:name', 'board:eval:name', 'board:review:name', 'board:batch:name',
    'board:unity:name', 'board:godot:name', 'board:unreal:name', 'board:roblox:name',
    'board:three:name', 'board:gpu:name', 'board:bevy:name', 'board:phaser:name',
    'board:gamemaker:name', 'board:construct:name', 'board:playcanvas:name', 'board:defold:name',
    'board:gdevelop:name', 'board:babylon:name', 'board:setup:name', 'board:other-engines:name',
    'board:plan:name', 'board:loop:name',
  ];
  // 3 batches x 30 items = 90 items allowed; 4th batch of uncached items hits 429
  for (const target of ['fr', 'de', 'ja']) {
    const r = await request('/api/translate/batch', {
      ip: spamIp,
      body: { target_lang: target, items: catalogIds.map((id) => ({ entity_type: 'catalog', entity_id: id })) },
    });
    assert.equal(r.status, 200);
  }
  const overLimit = await request('/api/translate/batch', {
    ip: spamIp,
    body: { target_lang: 'ko', items: [{ entity_type: 'catalog', entity_id: 'board:unity:name' }] },
  });
  assert.equal(overLimit.status, 429);

  // Cached read from same IP still succeeds!
  const cachedWhileLimited = await request('/api/translate/batch', {
    ip: spamIp,
    body: { target_lang: 'ja', items: [{ entity_type: 'catalog', entity_id: 'board:unity:name' }] },
  });
  assert.equal(cachedWhileLimited.status, 200);
  assert.equal(cachedWhileLimited.json().translations['catalog:board:unity:name'].cached, true);
}
