import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import serverless from 'serverless-http';

if (process.env.HB_SEO_FIXTURE) {
  const repoRoot = process.cwd();
  process.chdir(process.env.HB_SEO_FIXTURE);

  const { initLocalDb, queryOne, slugify } = await import('../server/lib/db.ts');
  const { seedIfEmpty } = await import('../server/lib/seed.ts');
  const { createApp } = await import('../server/app.ts');
  const { makeBlueprintSlug } = await import('../shared/seo-content.ts');
  const { guideSlug } = await import('../shared/discussions.ts');

  await initLocalDb();
  seedIfEmpty(false, { examples: true });
  const invoke = serverless(createApp());

  async function reqPath(route: string, headers: Record<string, string> = {}) {
    const [pathname, q] = route.split('?');
    return invoke(
      {
        httpMethod: 'GET',
        path: pathname,
        headers,
        queryStringParameters: Object.fromEntries(new URLSearchParams(q)),
        requestContext: {},
      },
      {},
    );
  }

  // 1. Word-boundary slugify regression check (preserves guideSlug while never slicing mid-word)
  const longSlug = slugify('How I Generate Pixel-Perfect 8-Frame Animated Spritesheets With Zero Mixels (Flux + Aseprite)');
  assert.ok(longSlug.length <= 72, `slug too long: ${longSlug}`);
  assert.doesNotMatch(longSlug, /-mix$|-is$/);
  const welcomeCheck = `${slugify('Welcome to Homebrewt.com — The #1 Forum for AI-First Video Game Development (Read First!)')}-manifesto`;
  assert.equal(welcomeCheck, guideSlug);

  // 2. Static robots.txt allows key AI search & training crawlers
  const robots = readFileSync(path.join(repoRoot, 'public', 'robots.txt'), 'utf8');
  for (const bot of ['OAI-SearchBot', 'PerplexityBot', 'Claude-SearchBot', 'GPTBot', 'ClaudeBot', 'Google-Extended']) {
    assert.ok(robots.includes(`User-agent: ${bot}`), `robots.txt missing ${bot}`);
  }
  assert.ok(robots.includes('Sitemap: https://homebrewt.com/sitemap-index.xml'));

  // 3. Dynamic Sitemap Index & all 8 Shards
  const sIdx = await reqPath('/sitemap-index.xml');
  assert.equal(sIdx.statusCode, 200);
  assert.match(String(sIdx.headers?.['content-type'] || ''), /application\/xml/i);
  assert.match(sIdx.body, /<sitemapindex/);
  for (const shard of ['core', 'forums', 'threads', 'tools', 'blueprints', 'rules', 'guides', 'profiles']) {
    const sh = await reqPath(`/sitemaps/${shard}.xml`);
    assert.equal(sh.statusCode, 200, `shard ${shard}`);
    assert.match(String(sh.headers?.['content-type'] || ''), /application\/xml/i);
    assert.match(sh.body, /<urlset/);
    assert.doesNotMatch(sh.body, /\/marketplace|\/f\/mkt-|jr-vip-lounge|pipeline-vault/i, `leak in shard ${shard}`);
  }

  // 4. llms.txt, llms-full.txt & raw /rules/:slug.md
  const llms = await reqPath('/llms.txt');
  assert.equal(llms.statusCode, 200);
  assert.match(String(llms.headers?.['content-type'] || ''), /text\/markdown/i);
  assert.match(llms.body, /Homebrewt\.com/);
  assert.match(llms.body, /not affiliated with Homebrew/i);
  assert.doesNotMatch(llms.body, /marketplace|mkt-/i);

  const llmsFull = await reqPath('/llms-full.txt');
  assert.equal(llmsFull.statusCode, 200);
  assert.ok(llmsFull.body.length > 3000);

  const rawRule = await reqPath('/rules/godot-4-claude-md.md');
  assert.equal(rawRule.statusCode, 200);
  assert.match(String(rawRule.headers?.['x-robots-tag'] || ''), /noindex, follow/i);
  assert.match(rawRule.body, /CharacterBody2D/);

  const sampleThread = queryOne<{ slug: string }>("SELECT slug FROM threads WHERE slug LIKE '%breaking-game-state%' LIMIT 1")!;
  assert.ok(sampleThread?.slug, 'expected seeded game-state thread');

  // 5. SSR HTML for AI crawlers (zero JS execution) across every canonical hub
  const botHeaders = { 'user-agent': 'OAI-SearchBot/1.0' };
  const ssrChecks: [string, RegExp[]][] = [
    ['/', [/AI Game Dev &amp; Vibe Coding Games Community/, /"@type":"Organization"/, /"@type":"WebSite"/, /<h1/]],
    ['/about', [/Brand Disambiguation/, /HomebrewTalk/, /"@type":"AboutPage"/]],
    ['/tools', [/AI Game Dev Tools/, /\/tools\/claude-code/, /"@type":"ItemList"/]],
    ['/tools/claude-code', [/Claude Code for AI Game Development/, /Code-Only Exempt/, /"@type":"SoftwareApplication"/, /"@type":"AggregateRating"/]],
    ['/tools/compare/claude-code-vs-cursor-game-dev', [/Quick Verdict/, /<table/, /"@type":"FAQPage"/]],
    ['/blueprints', [/Prompt &amp; Workflow Blueprints/, /\/blueprints\//]],
    [`/blueprints/${makeBlueprintSlug(4, 'Grammar-Constrained NPC Memory & Action System Prompt')}`, [/GBNF grammar/, /"@type":"TechArticle"/]],
    ['/rules', [/CLAUDE\.md/, /\/rules\/godot-4-claude-md/]],
    ['/rules/godot-4-claude-md', [/CharacterBody2D/, /"@type":"SoftwareSourceCode"/]],
    ['/guides', [/Vibe Coding Games/, /\/guides\/vibe-coding-games-complete-playbook/]],
    ['/guides/vibe-coding-games-complete-playbook', [/Quick Answer/, /Prompt Wall/, /"@type":"FAQPage"/]],
    ['/benchmarks/gamedev-llm-benchmark-2026', [/Q4 2026/, /"@type":"Dataset"/, /<table/]],
    ['/f/ai-coding-agents', [/AI Coding Workflows/, /"@type":"CollectionPage"/]],
    [`/t/${guideSlug}`, [/"@type":"DiscussionForumPosting"/, /rel="canonical"/]],
    [`/t/${sampleThread.slug}`, [/"@type":"DiscussionForumPosting"/, /rel="canonical"/, /og:image/]],
    ['/u/FounderAlex', [/"@type":"ProfilePage"/, /index, follow/]],
  ];

  for (const [route, patterns] of ssrChecks) {
    const res = await reqPath(route, botHeaders);
    assert.equal(res.statusCode, 200, `${route} returned ${res.statusCode}`);
    assert.match(String(res.headers?.['content-type'] || ''), /text\/html/i);
    assert.ok(res.body.length > 2000, `${route} SSR HTML unexpectedly short (${res.body.length} bytes)`);
    assert.doesNotMatch(res.body, /<div id="root"><\/div>/, `${route} rendered empty SPA shell!`);
    assert.doesNotMatch(res.body, /Founding Seller|pre-launch vault/i, `${route} leaked unreleased marketplace`);
    for (const pat of patterns) {
      assert.match(res.body, pat, `${route} missing pattern ${pat}`);
    }
  }

  // 6. Numeric blueprint ID redirects 301 -> canonical slug
  const bpRedir = await reqPath('/blueprints/4');
  assert.equal(bpRedir.statusCode, 301);
  assert.match(String(bpRedir.headers?.location || ''), /^\/blueprints\/grammar-constrained-.*-4$/);

  // 7. True 404s (no Soft 404s!), 403 on VIP boards, 302 on hidden marketplace, noindex on utility routes
  for (const missing of ['/t/nonexistent-thread-xyz', '/tools/fake-tool', '/rules/fake-rule', '/totally-invalid-page']) {
    const res = await reqPath(missing);
    assert.equal(res.statusCode, 404, `${missing} should return 404, got ${res.statusCode}`);
    assert.match(res.body, /noindex, follow/);
  }

  const vipBoard = await reqPath('/f/jr-vip-lounge');
  assert.equal(vipBoard.statusCode, 403);
  assert.match(vipBoard.body, /noindex, nofollow/);

  const hiddenMkt = await reqPath('/marketplace');
  assert.equal(hiddenMkt.statusCode, 302);

  const searchPage = await reqPath('/search?q=godot');
  assert.equal(searchPage.statusCode, 200);
  assert.match(searchPage.body, /noindex, nofollow/);

  // 8. Dynamic OG SVG card & Tool/Blueprint detail APIs
  const og = await reqPath('/api/og.svg?title=Godot+4+MCP&badge=GUIDE');
  assert.equal(og.statusCode, 200);
  assert.match(String(og.headers?.['content-type'] || ''), /image\/svg\+xml/i);

  const toolApi = await reqPath('/api/tools/claude-code');
  assert.equal(toolApi.statusCode, 200);
  const toolJson = JSON.parse(toolApi.body);
  assert.equal(toolJson.tool.steam_disclosure.tier, 'backend_exempt');

  const bpApi = await reqPath('/api/blueprints/4');
  assert.equal(bpApi.statusCode, 200);
  const bpJson = JSON.parse(bpApi.body);
  assert.ok(bpJson.blueprint.slug.endsWith('-4'));
} else {
  test('SEO & AEO SSR HTML, JSON-LD, sitemaps, llms.txt, 404s, and programmatic hubs pass all checks', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'homebrewt-seo-'));
    try {
      const runner = spawnSync(process.execPath, ['--import', 'tsx', import.meta.filename], {
        encoding: 'utf8',
        env: { ...process.env, NETLIFY: '', AWS_LAMBDA_FUNCTION_NAME: '', HB_SEO_FIXTURE: dir },
      });
      assert.equal(runner.status, 0, runner.stderr || runner.stdout);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
