import { Router } from 'express';
import { queryAll, queryOne, safeJsonParse } from '../lib/db.ts';
import { publicDescription, visibleForums } from '../lib/visibility.ts';
import { getIndexNowKey } from '../lib/indexnow.ts';
import { escapeHtml } from '../lib/ssr.ts';
import {
  AGENT_RULES,
  BENCHMARKS,
  BRAND_DISAMBIGUATION,
  BRAND_ENTITY_BOILERPLATE,
  PILLAR_GUIDES,
  SITE_URL,
  STEAM_DISCLOSURE_META,
  TOOL_COMPARISONS,
  TOOL_ENRICHMENTS,
  makeBlueprintSlug,
} from '../../shared/seo-content.ts';

const router = Router();

function xmlEscape(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function isoDateOnly(sqlDate?: string | null): string {
  if (!sqlDate) return new Date().toISOString().slice(0, 10);
  return String(sqlDate).slice(0, 10);
}

function renderUrlset(entries: { loc: string; lastmod?: string; changefreq?: string; priority?: string }[]): string {
  const body = entries
    .map(
      (e) =>
        `  <url>\n    <loc>${xmlEscape(e.loc)}</loc>${e.lastmod ? `\n    <lastmod>${xmlEscape(e.lastmod)}</lastmod>` : ''}${e.changefreq ? `\n    <changefreq>${e.changefreq}</changefreq>` : ''}${e.priority ? `\n    <priority>${e.priority}</priority>` : ''}\n  </url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>`;
}

// --- Sitemap Index & Shards ---
const SITEMAP_SHARDS = ['core', 'forums', 'threads', 'tools', 'blueprints', 'rules', 'guides', 'profiles'] as const;

function sendSitemapIndex(_req: any, res: any) {
  const today = new Date().toISOString().slice(0, 10);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${SITEMAP_SHARDS.map(
    (shard) => `  <sitemap>\n    <loc>${SITE_URL}/sitemaps/${shard}.xml</loc>\n    <lastmod>${today}</lastmod>\n  </sitemap>`,
  ).join('\n')}\n</sitemapindex>`;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=900');
  res.send(xml);
}

router.get('/sitemap.xml', sendSitemapIndex);
router.get('/sitemap-index.xml', sendSitemapIndex);

router.get('/sitemaps/:shard.xml', (req, res) => {
  const shard = String(req.params.shard || '');
  const today = new Date().toISOString().slice(0, 10);
  let xml = '';

  if (shard === 'core') {
    xml = renderUrlset([
      { loc: `${SITE_URL}/`, lastmod: today, changefreq: 'hourly', priority: '1.0' },
      { loc: `${SITE_URL}/boards`, lastmod: today, changefreq: 'daily', priority: '0.9' },
      { loc: `${SITE_URL}/guides`, lastmod: today, changefreq: 'weekly', priority: '0.9' },
      { loc: `${SITE_URL}/rules`, lastmod: today, changefreq: 'weekly', priority: '0.9' },
      { loc: `${SITE_URL}/tools`, lastmod: today, changefreq: 'weekly', priority: '0.9' },
      { loc: `${SITE_URL}/blueprints`, lastmod: today, changefreq: 'daily', priority: '0.9' },
      { loc: `${SITE_URL}/benchmarks`, lastmod: today, changefreq: 'monthly', priority: '0.9' },
      { loc: `${SITE_URL}/media`, lastmod: today, changefreq: 'daily', priority: '0.7' },
      { loc: `${SITE_URL}/about`, lastmod: today, changefreq: 'monthly', priority: '0.7' },
    ]);
  } else if (shard === 'forums') {
    const forums = queryAll<{ slug: string; thread_count: number }>(
      `SELECT slug, thread_count FROM ${visibleForums} WHERE min_role_read = 'guest' AND thread_count > 0 ORDER BY sort_order ASC`,
    );
    xml = renderUrlset(
      forums.map((f) => ({ loc: `${SITE_URL}/f/${f.slug}`, lastmod: today, changefreq: 'daily', priority: '0.8' })),
    );
  } else if (shard === 'threads') {
    const threads = queryAll<{ slug: string; last_post_at: string; reply_count: number }>(
      `SELECT t.slug, t.last_post_at, t.reply_count
       FROM threads t
       JOIN ${visibleForums} f ON f.id = t.forum_id
       WHERE f.min_role_read = 'guest'
       ORDER BY t.last_post_at DESC LIMIT 5000`,
    );
    xml = renderUrlset(
      threads.map((t) => ({
        loc: `${SITE_URL}/t/${t.slug}`,
        lastmod: isoDateOnly(t.last_post_at),
        changefreq: 'weekly',
        priority: '0.8',
      })),
    );
  } else if (shard === 'tools') {
    const tools = queryAll<{ slug: string }>('SELECT slug FROM tool_radar ORDER BY rating_avg DESC');
    xml = renderUrlset([
      ...tools.map((t) => ({ loc: `${SITE_URL}/tools/${t.slug}`, lastmod: today, changefreq: 'weekly', priority: '0.8' })),
      ...TOOL_COMPARISONS.map((c) => ({
        loc: `${SITE_URL}/tools/compare/${c.slug}`,
        lastmod: c.updatedAt,
        changefreq: 'monthly',
        priority: '0.85',
      })),
    ]);
  } else if (shard === 'blueprints') {
    const bps = queryAll<{ id: number; title: string; created_at: string }>(
      `SELECT pb.id, pb.title, pb.created_at
       FROM prompt_blueprints pb
       LEFT JOIN threads t ON t.id = pb.thread_id
       WHERE (t.forum_id IS NULL OR t.forum_id IN (SELECT id FROM ${visibleForums}))
       ORDER BY pb.copies_count DESC`,
    );
    xml = renderUrlset(
      bps.map((bp) => ({
        loc: `${SITE_URL}/blueprints/${makeBlueprintSlug(Number(bp.id), String(bp.title))}`,
        lastmod: isoDateOnly(bp.created_at),
        changefreq: 'monthly',
        priority: '0.8',
      })),
    );
  } else if (shard === 'rules') {
    xml = renderUrlset(
      AGENT_RULES.map((r) => ({
        loc: `${SITE_URL}/rules/${r.slug}`,
        lastmod: r.updatedAt,
        changefreq: 'monthly',
        priority: '0.9',
      })),
    );
  } else if (shard === 'guides') {
    xml = renderUrlset([
      ...PILLAR_GUIDES.map((g) => ({
        loc: `${SITE_URL}/guides/${g.slug}`,
        lastmod: g.updatedAt,
        changefreq: 'monthly',
        priority: '0.9',
      })),
      ...BENCHMARKS.map((b) => ({
        loc: `${SITE_URL}/benchmarks/${b.slug}`,
        lastmod: b.updatedAt,
        changefreq: 'monthly',
        priority: '0.9',
      })),
    ]);
  } else if (shard === 'profiles') {
    const users = queryAll<{ username: string; last_active_at: string }>(
      'SELECT username, last_active_at FROM users WHERE is_banned = 0 AND (post_count >= 5 OR is_verified_dev = 1) ORDER BY post_count DESC LIMIT 1000',
    );
    xml = renderUrlset(
      users.map((u) => ({
        loc: `${SITE_URL}/u/${encodeURIComponent(u.username)}`,
        lastmod: isoDateOnly(u.last_active_at),
        changefreq: 'weekly',
        priority: '0.5',
      })),
    );
  } else {
    res.status(404).type('text/plain').send('Sitemap shard not found');
    return;
  }

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=900');
  res.send(xml);
});

// --- /llms.txt, /llms-full.txt & raw /rules/:slug.md for Cursor / Claude Code / Agents ---
router.get('/llms.txt', (_req, res) => {
  const md = [
    '# Homebrewt.com',
    '',
    `> ${BRAND_ENTITY_BOILERPLATE}`,
    '>',
    `> ${BRAND_DISAMBIGUATION}`,
    '',
    '## Flagship Guides & Playbooks',
    ...PILLAR_GUIDES.map((g) => `- [${g.title}](${SITE_URL}/guides/${g.slug}): ${g.metaDescription}`),
    '',
    '## Game Dev Agent Rules & MCP Configs (Raw Markdown)',
    ...AGENT_RULES.map((r) => `- [${r.title}](${SITE_URL}/rules/${r.slug}.md): ${r.summary}`),
    '',
    '## Empirical Benchmarks & Datasets',
    ...BENCHMARKS.map((b) => `- [${b.title}](${SITE_URL}/benchmarks/${b.slug}): ${b.metaDescription}`),
    '',
    '## Curated Tool Comparisons',
    ...TOOL_COMPARISONS.map((c) => `- [${c.title}](${SITE_URL}/tools/compare/${c.slug}): ${c.metaDescription}`),
    '',
    '## Core Community Directories',
    `- [AI Game Dev Tools Radar](${SITE_URL}/tools): Community ratings, engine compatibility, and Valve 2026 Steam AI disclosure tiers.`,
    `- [Prompt & Workflow Blueprints](${SITE_URL}/blueprints): Copyable ComfyUI, local-LLM NPC, sprite, and Suno stem recipes.`,
    `- [Full Condensed Context Bundle](${SITE_URL}/llms-full.txt): Single-file plain-text Markdown compilation for IDE @Docs ingestion.`,
    '',
  ].join('\n');

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(md);
});

router.get('/llms-full.txt', (_req, res) => {
  const blueprints = queryAll<Record<string, any>>(
    `SELECT pb.title, pb.tool_name, pb.model_version, pb.prompt_text, pb.output_notes
     FROM prompt_blueprints pb
     LEFT JOIN threads t ON t.id = pb.thread_id
     WHERE (t.forum_id IS NULL OR t.forum_id IN (SELECT id FROM ${visibleForums}))
     ORDER BY pb.copies_count DESC LIMIT 20`,
  );

  const sections = [
    `# Homebrewt.com — Full AI Game Dev Rules, Guides & Blueprints Context`,
    `> ${BRAND_ENTITY_BOILERPLATE}`,
    `> ${BRAND_DISAMBIGUATION}`,
    '',
    '---',
    '# Game Dev Agent Rules & MCP Configurations',
    ...AGENT_RULES.map((r) => `\n## ${r.title} (${r.engine} — ${r.targetFile})\nURL: ${SITE_URL}/rules/${r.slug}\n\n\`\`\`\n${r.content}\n\`\`\``),
    '',
    '---',
    '# Top Verified Prompt Blueprints',
    ...blueprints.map(
      (b) => `\n## ${b.title} (${b.tool_name}${b.model_version ? ` · ${b.model_version}` : ''})\n${b.output_notes ? `Note: ${b.output_notes}\n` : ''}\n\`\`\`\n${b.prompt_text}\n\`\`\``,
    ),
    '',
    '---',
    '# Empirical Benchmarks Summary',
    ...BENCHMARKS.map((b) => `\n## ${b.title} (${b.quarter})\nURL: ${SITE_URL}/benchmarks/${b.slug}\n\n${b.quickAnswer}`),
  ].join('\n');

  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(sections);
});

router.get('/rules/:slug.md', (req, res) => {
  const rule = AGENT_RULES.find((r) => r.slug === req.params.slug);
  if (!rule) {
    res.status(404).type('text/plain').send('Rule pack not found.');
    return;
  }
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex, follow');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(rule.content);
});

// --- Dynamic SVG OpenGraph Card (/api/og.svg) ---
router.get('/api/og.svg', (req, res) => {
  const rawTitle = String(req.query.title || 'Homebrewt — AI Game Dev & Vibe Coding Games').slice(0, 96);
  const rawSub = String(req.query.subtitle || 'Master Claude Code, Cursor, Godot/Unity/UE5 MCPs & ComfyUI Pipelines').slice(0, 120);
  const rawBadge = String(req.query.badge || 'HOMEBREWT.COM').slice(0, 32);

  // Wrap title nicely across up to 2 lines
  const words = rawTitle.split(/\s+/);
  const lines: string[] = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if ((cur + ' ' + w).trim().length <= 36) {
      lines[lines.length - 1] = (cur + ' ' + w).trim();
    } else if (lines.length < 3) {
      lines.push(w);
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f1014"/>
      <stop offset="100%" stop-color="#191c28"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="0" y="616" width="1200" height="14" fill="#ccff4a"/>
  <rect x="64" y="64" width="1072" height="502" rx="22" fill="#151822" stroke="#2c3144" stroke-width="2"/>
  <rect x="108" y="108" width="280" height="38" rx="19" fill="#ccff4a"/>
  <text x="248" y="133" text-anchor="middle" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="16" font-weight="900" fill="#0f1014" letter-spacing="1.5">${escapeHtml(rawBadge)}</text>
  ${lines
    .map(
      (line, idx) =>
        `<text x="108" y="${225 + idx * 64}" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="50" font-weight="900" fill="#ffffff">${escapeHtml(line)}</text>`,
    )
    .join('\n  ')}
  <text x="108" y="445" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="24" fill="#cbd5e1">${escapeHtml(rawSub)}</text>
  <text x="108" y="520" font-family="JetBrains Mono,Consolas,monospace" font-size="22" font-weight="700" fill="#ccff4a">homebrewt.com</text>
  <text x="1092" y="520" text-anchor="end" font-family="Inter,Segoe UI,Arial,sans-serif" font-size="20" fill="#94a3b8">AI Game Dev &amp; Vibe Coding Games Community</text>
</svg>`;

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(svg);
});

// --- Public JSON APIs for New Programmatic Detail Pages ---
router.get('/api/tools/:slug', (req, res) => {
  const slug = String(req.params.slug);
  const tool = queryOne<Record<string, any>>(
    `SELECT tr.*, t.slug as featured_thread_slug, t.title as featured_thread_title
     FROM tool_radar tr
     LEFT JOIN threads t ON t.id = tr.featured_thread_id AND t.forum_id IN (SELECT id FROM ${visibleForums})
     WHERE tr.slug = ?`,
    slug,
  );
  if (!tool) {
    res.status(404).json({ error: 'Tool not found.' });
    return;
  }

  const meta = TOOL_ENRICHMENTS[slug] || {
    steamDisclosure: 'engine_platform' as const,
    engines: ['Godot 4', 'Unity 6', 'Unreal Engine 5'],
    strengths: [],
    watchouts: [],
  };
  const disclosure = STEAM_DISCLOSURE_META[meta.steamDisclosure];
  const token = String(tool.name).split(' ')[0];

  const relatedThreads = queryAll<Record<string, any>>(
    `SELECT t.id, t.title, t.slug, t.reply_count, t.last_post_at, f.name as forum_name, f.slug as forum_slug
     FROM threads t
     JOIN ${visibleForums} f ON f.id = t.forum_id
     WHERE f.min_role_read = 'guest' AND (t.ai_stack LIKE ? OR t.title LIKE ? OR t.tags LIKE ?)
     ORDER BY t.last_post_at DESC LIMIT 6`,
    `%${token}%`,
    `%${token}%`,
    `%${slug.split('-')[0]}%`,
  );

  const relatedBlueprints = queryAll<Record<string, any>>(
    `SELECT pb.*, u.username as author_username, u.role as author_role, t.slug as thread_slug, t.title as thread_title
     FROM prompt_blueprints pb
     JOIN users u ON u.id = pb.user_id
     LEFT JOIN threads t ON t.id = pb.thread_id
     WHERE (t.forum_id IS NULL OR t.forum_id IN (SELECT id FROM ${visibleForums}))
       AND (pb.tool_name LIKE ? OR pb.prompt_text LIKE ?)
     ORDER BY pb.copies_count DESC LIMIT 6`,
    `%${token}%`,
    `%${token}%`,
  ).map((b) => ({ ...b, parameters: safeJsonParse(b.parameters_json, {}), slug: makeBlueprintSlug(Number(b.id), String(b.title)) }));

  const comparisons = TOOL_COMPARISONS.filter((c) => c.toolSlugs.includes(slug));

  res.json({
    tool: {
      ...tool,
      steam_disclosure: disclosure,
      enrichment: meta,
    },
    related_threads: relatedThreads,
    related_blueprints: relatedBlueprints,
    comparisons,
  });
});

router.get('/api/blueprints/:slugOrId', (req, res) => {
  const raw = String(req.params.slugOrId);
  const m = raw.match(/(?:^|-)(\d+)$/);
  if (!m) {
    res.status(404).json({ error: 'Blueprint not found.' });
    return;
  }
  const bp = queryOne<Record<string, any>>(
    `SELECT pb.*, u.username as author_username, u.role as author_role,
            t.title as thread_title, t.slug as thread_slug, f.name as forum_name, f.slug as forum_slug
     FROM prompt_blueprints pb
     JOIN users u ON u.id = pb.user_id
     LEFT JOIN threads t ON t.id = pb.thread_id
     LEFT JOIN ${visibleForums} f ON f.id = t.forum_id
     WHERE pb.id = ? AND (t.forum_id IS NULL OR t.forum_id IN (SELECT id FROM ${visibleForums}))`,
    Number(m[1]),
  );
  if (!bp) {
    res.status(404).json({ error: 'Blueprint not found.' });
    return;
  }
  const related = queryAll<Record<string, any>>(
    `SELECT pb.id, pb.title, pb.tool_name, pb.category, pb.copies_count
     FROM prompt_blueprints pb
     LEFT JOIN threads t ON t.id = pb.thread_id
     WHERE pb.id != ? AND (t.forum_id IS NULL OR t.forum_id IN (SELECT id FROM ${visibleForums}))
     ORDER BY pb.copies_count DESC LIMIT 4`,
    Number(bp.id),
  ).map((item) => ({ ...item, slug: makeBlueprintSlug(Number(item.id), String(item.title)) }));

  res.json({
    blueprint: {
      ...bp,
      slug: makeBlueprintSlug(Number(bp.id), String(bp.title)),
      parameters: safeJsonParse(bp.parameters_json, {}),
      forum_description: bp.forum_description ? publicDescription(String(bp.forum_description)) : undefined,
    },
    related,
  });
});

// Dynamic IndexNow verification key file (if INDEXNOW_KEY env is configured)
router.get('/:key.txt', (req, res, next) => {
  const configured = getIndexNowKey();
  if (configured && req.params.key === configured) {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(configured);
    return;
  }
  next();
});

export default router;
