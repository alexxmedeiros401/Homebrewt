import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { queryAll, queryOne, safeJsonParse } from './db.ts';
import { publicDescription, publicPost, readableForumIds, visibleForums } from './visibility.ts';
import { MARKETPLACE_RELEASED } from '../../shared/marketplace.ts';
import { trendWindow, trendWindows } from '../../shared/discussions.ts';
import { forumMap, platforms, supportsPlatform } from '../../shared/forum-map.ts';
import { boardById } from '../../shared/board-routing.ts';
import { homeIndex } from './home.ts';
import { trendingJoin, trendingOrder } from './trending.ts';
import {
  AGENT_RULES,
  BENCHMARKS,
  BRAND_DESCRIPTION,
  BRAND_DISAMBIGUATION,
  BRAND_ENTITY_BOILERPLATE,
  BRAND_TITLE,
  PILLAR_GUIDES,
  SITE_NAME,
  SITE_URL,
  STEAM_DISCLOSURE_META,
  TOOL_COMPARISONS,
  TOOL_ENRICHMENTS,
  makeBlueprintSlug,
} from '../../shared/seo-content.ts';

interface PageSeoPayload {
  status: number;
  title: string;
  description: string;
  canonical: string;
  robots: string;
  ogType?: string;
  ogImage?: string;
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
  ssrHtml: string;
  redirectTo?: string;
}

const AI_BOT_PATTERN =
  /(OAI-SearchBot|ChatGPT-User|GPTBot|PerplexityBot|Perplexity-User|Claude-SearchBot|Claude-User|ClaudeBot|Googlebot|Google-Extended|Bingbot|Applebot)/i;

let cachedTemplate: string | null = null;

function loadHtmlTemplate(): string {
  if (cachedTemplate) return cachedTemplate;
  const candidates = [
    path.resolve(process.cwd(), 'dist', 'index.html'),
    path.resolve('/var/task', 'dist', 'index.html'),
    path.resolve(process.cwd(), 'index.html'),
  ];
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      cachedTemplate = fs.readFileSync(file, 'utf8');
      return cachedTemplate;
    }
  }
  return `<!doctype html><html lang="en" class="dark"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>${escapeHtml(BRAND_TITLE)}</title></head><body class="bg-[#0f1014] text-[#eef0f6]"><div id="root"></div></body></html>`;
}

export function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stripMarkup(raw: string, maxLen = 300): string {
  const cleaned = String(raw || '')
    .replace(/\[QUOTE[^\]]*\][\s\S]*?\[\/QUOTE\]/gi, ' ')
    .replace(/\[SPOILER[^\]]*\][\s\S]*?\[\/SPOILER\]/gi, ' ')
    .replace(/\[\/?CALLOUT\]/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*`>_~[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  const cut = cleaned.slice(0, maxLen);
  const idx = cut.lastIndexOf(' ');
  return `${(idx > 80 ? cut.slice(0, idx) : cut).trim()}…`;
}

function toIsoDate(sqlDate: string | null | undefined): string {
  if (!sqlDate) return new Date().toISOString();
  const str = String(sqlDate);
  if (str.includes('T')) return str.endsWith('Z') ? str : `${str}Z`;
  return `${str.replace(' ', 'T')}Z`;
}

function safeJsonLd(data: Record<string, unknown> | Record<string, unknown>[]): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

function ogImageUrl(title: string, subtitle: string, badge = 'HOMEBREWT'): string {
  const params = new URLSearchParams({
    title: title.slice(0, 96),
    subtitle: subtitle.slice(0, 120),
    badge: badge.slice(0, 32),
  });
  return `${SITE_URL}/api/og.svg?${params.toString()}`;
}

export function organizationGraphNodes(): Record<string, unknown>[] {
  return [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      alternateName: ['Homebrewt.com', 'Homebrewt AI Game Dev'],
      url: `${SITE_URL}/`,
      logo: {
        '@type': 'ImageObject',
        '@id': `${SITE_URL}/#logo`,
        url: `${SITE_URL}/brand/hb-icon.png`,
        width: 512,
        height: 512,
      },
      description: BRAND_ENTITY_BOILERPLATE,
      sameAs: ['https://github.com/homebrewt', 'https://x.com/homebrewt', 'https://youtube.com/@homebrewt'],
      knowsAbout: [
        { '@type': 'Thing', name: 'AI Game Development', url: `${SITE_URL}/` },
        { '@type': 'Thing', name: 'Vibe Coding Games', url: `${SITE_URL}/guides/vibe-coding-games-complete-playbook` },
        { '@type': 'Thing', name: 'Video game development', sameAs: 'https://www.wikidata.org/wiki/Q1137105' },
        { '@type': 'Thing', name: 'Generative artificial intelligence', sameAs: 'https://www.wikidata.org/wiki/Q115564437' },
        { '@type': 'Thing', name: 'Godot', sameAs: 'https://www.wikidata.org/wiki/Q16972633' },
        { '@type': 'Thing', name: 'Unity', sameAs: 'https://www.wikidata.org/wiki/Q63966' },
        { '@type': 'Thing', name: 'Unreal Engine', sameAs: 'https://www.wikidata.org/wiki/Q608276' },
        { '@type': 'Thing', name: 'Blender', sameAs: 'https://www.wikidata.org/wiki/Q173136' },
      ],
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: BRAND_TITLE,
      publisher: { '@id': `${SITE_URL}/#organization` },
      inLanguage: 'en-US',
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${SITE_URL}/search?q={search_term_string}`,
        },
        'query-input': 'required name=search_term_string',
      },
    },
  ];
}

function breadcrumbs(items: { name: string; url: string }[]): Record<string, unknown> {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

function wrapSsrShell(innerHtml: string): string {
  return `<div class="hb-ssr-shell" style="max-width:960px;margin:0 auto;padding:24px;color:#eef0f6;font-family:Inter,system-ui,sans-serif;line-height:1.6">
  <header style="border-bottom:1px solid #262a36;padding-bottom:14px;margin-bottom:20px">
    <a href="/" style="color:#ccff4a;font-weight:900;text-decoration:none;font-size:18px">Homebrewt.com</a>
    <nav aria-label="Primary navigation" style="margin-top:8px;display:flex;flex-wrap:wrap;gap:14px;font-size:14px">
      <a href="/" style="color:#cbd5e1">Latest</a>
      <a href="/#forums" style="color:#cbd5e1">Forums</a>
      <a href="/guides" style="color:#cbd5e1">Guides</a>
      <a href="/rules" style="color:#cbd5e1">Agent Rules</a>
      <a href="/tools" style="color:#cbd5e1">AI Tools</a>
      <a href="/blueprints" style="color:#cbd5e1">Blueprints</a>
      <a href="/benchmarks" style="color:#cbd5e1">Benchmarks</a>
      <a href="/about" style="color:#cbd5e1">About</a>
    </nav>
  </header>
  <main>${innerHtml}</main>
  <footer style="border-top:1px solid #262a36;margin-top:28px;padding-top:14px;font-size:12px;color:#94a3b8">
    <p>${escapeHtml(BRAND_ENTITY_BOILERPLATE)}</p>
    <p>${escapeHtml(BRAND_DISAMBIGUATION)}</p>
  </footer>
</div>`;
}

function directoryHtml(platform: string, category?: string) {
  const scope = platform ? '?platform=' + platform : '';
  return forumMap.filter(s => !category || s.id === category).map(s => {
    const boards = s.boards.filter(b => supportsPlatform(b, platform));
    const links = boards.map(b => `<li><a href="/boards/${b.id}${scope}">${escapeHtml(b.name)}</a></li>`);
    return `<section id="group-${s.id}"><h3><a href="/boards/category/${s.id}${scope}">${escapeHtml(s.title)}</a></h3>
      <ul>${links.slice(0, 12).join('')}</ul>
      ${links.length > 12 ? '<details><summary>Show more</summary><ul>' + links.slice(12).join('') + '</ul></details>' : ''}
    </section>`;
  }).join('');
}

function renderHomePayload(req: Request): PageSeoPayload {
  const platform = platforms.find(p => p === req.query.platform) || '';
  const period = trendWindow(req.query.window);
  const following = req.query.order === 'following';
  const combined = req.query.view !== 'all' && !['latest', 'newest'].includes(String(req.query.order));
  const trending = req.query.order === 'trending';
  // The cacheable page never embeds private Following results, even with a session.
  const ids = combined && !following
    ? homeIndex(readableForumIds('guest'), platform, period).page.map(row => row.id)
    : undefined;
  const threads = following || ids?.length === 0 ? [] : queryAll<Record<string, any>>(
    `SELECT t.id, t.title, t.slug, t.reply_count, t.created_at, t.last_post_at, t.engine,
            f.name as forum_name, f.slug as forum_slug, u.username as author_username,
            (SELECT content FROM posts WHERE thread_id = t.id ORDER BY post_number ASC LIMIT 1) as first_post
     FROM threads t
     JOIN ${visibleForums} f ON f.id = t.forum_id
     JOIN categories c ON c.id = f.category_id
     JOIN users u ON u.id = t.user_id
     ${!combined && trending ? trendingJoin(period) : ''}
     WHERE f.min_role_read = 'guest' AND c.min_role_read = 'guest'
     ${ids ? 'AND t.id IN (' + ids.map(() => '?').join(',') + ')' : ''}
     ORDER BY ${!combined && trending ? trendingOrder : 't.last_post_at DESC'} LIMIT 20`,
    ...(ids ?? []),
  );
  if (ids) threads.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));

  const threadListHtml = threads
    .map(
      (t) => `<article style="margin-bottom:16px">
      <h3 style="margin:0 0 4px"><a href="/t/${escapeHtml(t.slug)}" style="color:#ffffff">${escapeHtml(t.title)}</a></h3>
      <p style="margin:0 0 4px;color:#cbd5e1">${escapeHtml(stripMarkup(publicPost(String(t.first_post || '')), 180))}</p>
      <small style="color:#94a3b8">Board: <a href="/f/${escapeHtml(t.forum_slug)}" style="color:#ccff4a">${escapeHtml(t.forum_name)}</a> · By ${escapeHtml(t.author_username)} · ${Number(t.reply_count || 0)} replies</small>
    </article>`,
    )
    .join('\n');

  const guidesHtml = PILLAR_GUIDES.map(
    (g) => `<li><a href="/guides/${escapeHtml(g.slug)}" style="color:#ccff4a">${escapeHtml(g.title)}</a></li>`,
  ).join('');

  const rulesHtml = AGENT_RULES.map(
    (r) => `<li><a href="/rules/${escapeHtml(r.slug)}" style="color:#ccff4a">${escapeHtml(r.title)}</a></li>`,
  ).join('');

  return {
    status: 200,
    title: following ? `Following | ${SITE_NAME}` : trending ? `Trending · ${trendWindows[period]} | ${SITE_NAME}` : BRAND_TITLE,
    description: BRAND_DESCRIPTION,
    canonical: `${SITE_URL}/`,
    robots: 'index, follow',
    ogType: 'website',
    ogImage: ogImageUrl(BRAND_TITLE, 'Claude Code, Cursor, Godot/Unity/UE5 MCPs, ComfyUI Pipelines & Blueprints', 'AI GAME DEV COMMUNITY'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        {
          '@type': 'CollectionPage',
          '@id': `${SITE_URL}/#webpage`,
          url: `${SITE_URL}/`,
          name: BRAND_TITLE,
          description: BRAND_DESCRIPTION,
          isPartOf: { '@id': `${SITE_URL}/#website` },
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <h1>${escapeHtml(BRAND_TITLE)}</h1>
      <p>${escapeHtml(BRAND_DESCRIPTION)}</p>
      <section><h2>Latest.</h2>
        <nav><a href="/">For you</a> · <a href="/?order=following">Following</a></nav>
        ${following ? '<p>Sign in to see your feed.</p>' : threadListHtml || '<p>No discussions in this period.</p>'}
      </section>
      ${combined ? '<section id="forums"><h2>Forums.</h2>' + directoryHtml(platform) + '</section>' : ''}
      <section><h2>Flagship Vibe Coding &amp; MCP Guides</h2><ul>${guidesHtml}</ul></section>
      <section><h2>Game Engine CLAUDE.md, .cursorrules &amp; MCP Configs</h2><ul>${rulesHtml}</ul></section>
    `),
  };
}

function renderThreadPayload(slugOrId: string, pageParam: number): PageSeoPayload {
  const isNum = /^\d+$/.test(slugOrId);
  const thread = queryOne<Record<string, any>>(
    `SELECT t.*, f.name as forum_name, f.slug as forum_slug, f.min_role_read, f.is_marketplace
     FROM threads t
     JOIN ${visibleForums} f ON f.id = t.forum_id
     WHERE ${isNum ? 't.id = ?' : 't.slug = ?'}`,
    isNum ? Number(slugOrId) : slugOrId,
  );

  if (!thread) return renderNotFoundPayload(`/t/${slugOrId}`);
  if (thread.is_marketplace && !MARKETPLACE_RELEASED) {
    return { status: 302, redirectTo: '/', title: BRAND_TITLE, description: BRAND_DESCRIPTION, canonical: `${SITE_URL}/`, robots: 'noindex', ssrHtml: '' };
  }
  if (thread.min_role_read && thread.min_role_read !== 'guest') {
    return {
      status: 403,
      title: `Restricted Thread — ${SITE_NAME}`,
      description: 'This thread belongs to a members-only section on Homebrewt.com.',
      canonical: `${SITE_URL}/t/${thread.slug}`,
      robots: 'noindex, nofollow',
      ssrHtml: wrapSsrShell('<h1>Restricted Community Section</h1><p>Sign in with eligible rank to view this discussion.</p>'),
    };
  }

  const page = Math.max(1, pageParam || 1);
  const perPage = 15;
  const offset = (page - 1) * perPage;
  const posts = queryAll<Record<string, any>>(
    `SELECT p.*, u.username, u.role, u.is_verified_dev
     FROM posts p
     JOIN users u ON u.id = p.user_id
     WHERE p.thread_id = ?
     ORDER BY p.post_number ASC
     LIMIT ? OFFSET ?`,
    thread.id,
    perPage,
    offset,
  );

  const op = posts[0];
  const opText = publicPost(String(op?.content || ''));
  const opPlain = stripMarkup(opText, 240);
  const wordCount = opPlain.split(/\s+/).filter(Boolean).length;
  const replyCount = Number(thread.reply_count || 0);
  const isThin = wordCount < 15 && replyCount === 0;

  const blueprints = queryAll<Record<string, any>>(
    'SELECT * FROM prompt_blueprints WHERE thread_id = ? ORDER BY id ASC',
    thread.id,
  );

  const heroMedia = queryOne<{ url: string; thumbnail_url: string | null }>(
    `SELECT url, thumbnail_url FROM media_items
     WHERE thread_id = ? AND media_type IN ('image', 'before_after')
     ORDER BY sort_order ASC, id ASC LIMIT 1`,
    thread.id,
  );

  const canonical = page > 1 ? `${SITE_URL}/t/${thread.slug}?page=${page}` : `${SITE_URL}/t/${thread.slug}`;
  const ogImg = heroMedia?.thumbnail_url || heroMedia?.url
    ? `${SITE_URL}${heroMedia.thumbnail_url || heroMedia.url}`
    : ogImageUrl(String(thread.title), `${thread.forum_name} · ${replyCount} replies`, String(thread.engine || 'DISCUSSION').toUpperCase());

  const commentsJson = posts.slice(1).map((p) => ({
    '@type': 'Comment',
    text: stripMarkup(publicPost(String(p.content || '')), 1200),
    datePublished: toIsoDate(p.created_at),
    author: {
      '@type': 'Person',
      name: String(p.username),
      url: `${SITE_URL}/u/${encodeURIComponent(String(p.username))}`,
    },
  }));

  const forumPosting: Record<string, unknown> = {
    '@type': 'DiscussionForumPosting',
    '@id': `${SITE_URL}/t/${thread.slug}#post`,
    url: canonical,
    headline: String(thread.title),
    text: stripMarkup(opText, 4000),
    datePublished: toIsoDate(thread.created_at),
    dateModified: toIsoDate(thread.last_post_at || thread.updated_at),
    publisher: { '@id': `${SITE_URL}/#organization` },
    author: {
      '@type': 'Person',
      name: String(op?.username || 'Member'),
      url: `${SITE_URL}/u/${encodeURIComponent(String(op?.username || 'Member'))}`,
    },
    commentCount: replyCount,
    interactionStatistic: [
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/CommentAction',
        userInteractionCount: replyCount,
      },
      {
        '@type': 'InteractionCounter',
        interactionType: 'https://schema.org/LikeAction',
        userInteractionCount: Number(thread.reaction_count || 0),
      },
    ],
    comment: commentsJson,
  };

  const postsHtml = posts
    .map(
      (p) => `<article id="post-${Number(p.post_number)}" style="border-top:1px solid #262a36;padding:14px 0">
      <div style="font-size:13px;color:#94a3b8;margin-bottom:6px">
        <strong><a href="/u/${escapeHtml(encodeURIComponent(String(p.username)))}" style="color:#ccff4a">${escapeHtml(String(p.username))}</a></strong>
        ${p.is_solution ? ' · <strong>[Accepted Solution]</strong>' : ''}
        · #${Number(p.post_number)} · ${escapeHtml(String(p.created_at))}
      </div>
      <div style="white-space:pre-wrap;color:#e2e8f0">${escapeHtml(publicPost(String(p.content || '')))}</div>
    </article>`,
    )
    .join('\n');

  const bpHtml = blueprints.length
    ? `<section><h2>Attached Prompt Blueprints</h2>${blueprints
        .map(
          (bp) => `<article><h3><a href="/blueprints/${escapeHtml(makeBlueprintSlug(Number(bp.id), String(bp.title)))}" style="color:#ccff4a">${escapeHtml(String(bp.title))}</a></h3><pre>${escapeHtml(String(bp.prompt_text))}</pre></article>`,
        )
        .join('')}</section>`
    : '';

  return {
    status: 200,
    title: `${String(thread.title)} — ${SITE_NAME}`,
    description: opPlain || `${String(thread.title)} in ${String(thread.forum_name)} on Homebrewt.com.`,
    canonical,
    robots: isThin ? 'noindex, follow' : 'index, follow',
    ogType: 'article',
    ogImage: ogImg,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: String(thread.forum_name), url: `${SITE_URL}/f/${thread.forum_slug}` },
          { name: String(thread.title), url: canonical },
        ]),
        forumPosting,
      ],
    },
    ssrHtml: wrapSsrShell(`
      <p style="font-size:13px;color:#94a3b8"><a href="/f/${escapeHtml(String(thread.forum_slug))}" style="color:#ccff4a">${escapeHtml(String(thread.forum_name))}</a>${thread.engine ? ` · Engine: ${escapeHtml(String(thread.engine))}` : ''}</p>
      <h1>${escapeHtml(String(thread.title))}</h1>
      ${postsHtml}
      ${bpHtml}
    `),
  };
}

function renderForumBoardPayload(slug: string, pageParam: number): PageSeoPayload {
  if (!MARKETPLACE_RELEASED && slug.startsWith('mkt-')) {
    return { status: 302, redirectTo: '/', title: BRAND_TITLE, description: BRAND_DESCRIPTION, canonical: `${SITE_URL}/`, robots: 'noindex', ssrHtml: '' };
  }
  const forum = queryOne<Record<string, any>>(
    `SELECT * FROM ${visibleForums} WHERE slug = ?`,
    slug,
  );
  if (!forum) return renderNotFoundPayload(`/f/${slug}`);
  if (forum.min_role_read && forum.min_role_read !== 'guest') {
    return {
      status: 403,
      title: `${String(forum.name)} (Restricted) — ${SITE_NAME}`,
      description: 'Members-only community section on Homebrewt.com.',
      canonical: `${SITE_URL}/f/${forum.slug}`,
      robots: 'noindex, nofollow',
      ssrHtml: wrapSsrShell(`<h1>${escapeHtml(String(forum.name))}</h1><p>Restricted community section.</p>`),
    };
  }

  const page = Math.max(1, pageParam || 1);
  const perPage = 20;
  const threads = queryAll<Record<string, any>>(
    `SELECT t.title, t.slug, t.reply_count, t.last_post_at, u.username
     FROM threads t
     JOIN users u ON u.id = t.user_id
     WHERE t.forum_id = ?
     ORDER BY t.is_pinned DESC, t.bumped_at DESC
     LIMIT ? OFFSET ?`,
    forum.id,
    perPage,
    (page - 1) * perPage,
  );

  const desc = publicDescription(String(forum.description || ''));
  const canonical = page > 1 ? `${SITE_URL}/f/${forum.slug}?page=${page}` : `${SITE_URL}/f/${forum.slug}`;
  const isEmpty = Number(forum.thread_count || 0) === 0 && threads.length === 0;

  return {
    status: 200,
    title: `${String(forum.name)} — AI Game Dev Board | ${SITE_NAME}`,
    description: desc || `${String(forum.name)} discussions on Homebrewt.com.`,
    canonical,
    robots: isEmpty ? 'noindex, follow' : 'index, follow',
    ogImage: ogImageUrl(String(forum.name), desc, 'COMMUNITY BOARD'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: 'All Boards', url: `${SITE_URL}/boards` },
          { name: String(forum.name), url: canonical },
        ]),
        {
          '@type': 'CollectionPage',
          name: String(forum.name),
          description: desc,
          url: canonical,
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <h1>${escapeHtml(String(forum.name))}</h1>
      <p>${escapeHtml(desc)}</p>
      <ul>${threads.map((t) => `<li><a href="/t/${escapeHtml(t.slug)}" style="color:#ccff4a">${escapeHtml(t.title)}</a> — by ${escapeHtml(t.username)} (${Number(t.reply_count || 0)} replies)</li>`).join('')}</ul>
    `),
  };
}

function renderToolsIndexPayload(): PageSeoPayload {
  const tools = queryAll<Record<string, any>>(
    'SELECT * FROM tool_radar ORDER BY rating_avg DESC, votes_count DESC',
  );
  return {
    status: 200,
    title: `Best AI Game Dev Tools & Stacks (2026 Radar) — ${SITE_NAME}`,
    description:
      'Community-rated directory of AI coding agents, Godot/Unity/UE5 MCPs, 3D mesh generators, sprite pipelines, local NPC runtimes, and Steam AI disclosure classifications.',
    canonical: `${SITE_URL}/tools`,
    robots: 'index, follow',
    ogImage: ogImageUrl('AI Game Dev Tools Radar', 'Community ratings, engine compatibility & Steam AI disclosure badges', 'TOOLS DIRECTORY'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: 'AI Game Dev Tools', url: `${SITE_URL}/tools` },
        ]),
        {
          '@type': 'ItemList',
          name: 'AI Game Dev Tools Directory',
          itemListElement: tools.map((t, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: String(t.name),
            url: `${SITE_URL}/tools/${t.slug}`,
          })),
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <h1>Best AI Game Dev Tools &amp; Tech Stack Radar</h1>
      <p>Community-rated AI coding agents, game engine MCP bridges, 3D/2D asset generators, audio tools, and local NPC runtimes — each tagged with Valve’s 2026 Steam AI disclosure tier.</p>
      <ul>${tools
        .map((t) => {
          const meta = TOOL_ENRICHMENTS[String(t.slug)];
          const badge = meta ? STEAM_DISCLOSURE_META[meta.steamDisclosure].shortLabel : '';
          return `<li><a href="/tools/${escapeHtml(String(t.slug))}" style="color:#ccff4a"><strong>${escapeHtml(String(t.name))}</strong></a> (${escapeHtml(String(t.category))} · ${Number(t.rating_avg).toFixed(1)}/5 from ${Number(t.votes_count)} votes${badge ? ` · ${escapeHtml(badge)}` : ''}) — ${escapeHtml(String(t.description))}</li>`;
        })
        .join('')}</ul>
      <h2>Head-to-Head Comparisons</h2>
      <ul>${TOOL_COMPARISONS.map((c) => `<li><a href="/tools/compare/${escapeHtml(c.slug)}" style="color:#ccff4a">${escapeHtml(c.title)}</a></li>`).join('')}</ul>
    `),
  };
}

function renderToolDetailPayload(slug: string): PageSeoPayload {
  const tool = queryOne<Record<string, any>>(
    `SELECT tr.*, t.slug as featured_thread_slug, t.title as featured_thread_title
     FROM tool_radar tr
     LEFT JOIN threads t ON t.id = tr.featured_thread_id AND t.forum_id IN (SELECT id FROM ${visibleForums})
     WHERE tr.slug = ?`,
    slug,
  );
  if (!tool) return renderNotFoundPayload(`/tools/${slug}`);

  const meta = TOOL_ENRICHMENTS[slug];
  const disclosure = STEAM_DISCLOSURE_META[meta?.steamDisclosure || 'engine_platform'];
  const relatedThreads = queryAll<Record<string, any>>(
    `SELECT t.title, t.slug, t.reply_count, f.name as forum_name
     FROM threads t
     JOIN ${visibleForums} f ON f.id = t.forum_id
     WHERE f.min_role_read = 'guest' AND (t.ai_stack LIKE ? OR t.title LIKE ? OR t.tags LIKE ?)
     ORDER BY t.last_post_at DESC LIMIT 6`,
    `%${tool.name.split(' ')[0]}%`,
    `%${tool.name.split(' ')[0]}%`,
    `%${tool.slug.split('-')[0]}%`,
  );

  const canonical = `${SITE_URL}/tools/${tool.slug}`;
  return {
    status: 200,
    title: `${String(tool.name)} for Game Development: Reviews, Steam Disclosure & Workflows — ${SITE_NAME}`,
    description: `${String(tool.description)} Rated ${Number(tool.rating_avg).toFixed(1)}/5 by ${Number(tool.votes_count)} AI game developers on Homebrewt. ${disclosure.shortLabel}.`,
    canonical,
    robots: 'index, follow',
    ogImage: ogImageUrl(`${String(tool.name)} for Game Dev`, `${Number(tool.rating_avg).toFixed(1)}/5 (${Number(tool.votes_count)} votes) · ${disclosure.shortLabel}`, String(tool.category).toUpperCase()),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: 'AI Game Dev Tools', url: `${SITE_URL}/tools` },
          { name: String(tool.name), url: canonical },
        ]),
        {
          '@type': 'SoftwareApplication',
          name: String(tool.name),
          applicationCategory: 'DeveloperApplication',
          operatingSystem: 'Windows, macOS, Linux',
          url: String(tool.website),
          description: String(tool.description),
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Number(tool.rating_avg).toFixed(1),
            bestRating: '5',
            worstRating: '1',
            ratingCount: Number(tool.votes_count || 1),
          },
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <p style="color:#ccff4a;font-size:13px">${escapeHtml(String(tool.category))} · ${escapeHtml(disclosure.shortLabel)}</p>
      <h1>${escapeHtml(String(tool.name))} for AI Game Development</h1>
      <p>${escapeHtml(String(tool.description))}</p>
      <p><strong>Best for:</strong> ${escapeHtml(String(tool.best_for))} · <strong>Pricing:</strong> ${escapeHtml(String(tool.pricing_model))} · <strong>Community Rating:</strong> ${Number(tool.rating_avg).toFixed(1)} / 5 (${Number(tool.votes_count)} votes)</p>
      <h2>Steam AI Disclosure Status (2026 Valve Policy)</h2>
      <p><strong>${escapeHtml(disclosure.shortLabel)}:</strong> ${escapeHtml(disclosure.summary)}</p>
      ${meta?.engines?.length ? `<h2>Compatible Game Engines</h2><p>${escapeHtml(meta.engines.join(', '))}</p>` : ''}
      ${meta?.strengths?.length ? `<h2>Strengths</h2><ul>${meta.strengths.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ul>` : ''}
      ${meta?.watchouts?.length ? `<h2>Watchouts &amp; Production Caveats</h2><ul>${meta.watchouts.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>` : ''}
      ${meta?.setupSnippet ? `<h2>Quick Setup</h2><pre><code>${escapeHtml(meta.setupSnippet)}</code></pre>` : ''}
      ${relatedThreads.length ? `<h2>Related Homebrewt Community Threads</h2><ul>${relatedThreads.map((t) => `<li><a href="/t/${escapeHtml(t.slug)}" style="color:#ccff4a">${escapeHtml(t.title)}</a></li>`).join('')}</ul>` : ''}
    `),
  };
}

function renderComparisonPayload(slug: string): PageSeoPayload {
  const cmp = TOOL_COMPARISONS.find((c) => c.slug === slug);
  if (!cmp) return renderNotFoundPayload(`/tools/compare/${slug}`);
  const canonical = `${SITE_URL}/tools/compare/${cmp.slug}`;
  return {
    status: 200,
    title: `${cmp.title} — ${SITE_NAME}`,
    description: cmp.metaDescription,
    canonical,
    robots: 'index, follow',
    ogType: 'article',
    ogImage: ogImageUrl(cmp.title, cmp.metaDescription, 'TOOL COMPARISON'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: 'AI Tools', url: `${SITE_URL}/tools` },
          { name: cmp.title, url: canonical },
        ]),
        {
          '@type': 'TechArticle',
          headline: cmp.title,
          description: cmp.metaDescription,
          datePublished: `${cmp.updatedAt}T00:00:00Z`,
          dateModified: `${cmp.updatedAt}T00:00:00Z`,
          publisher: { '@id': `${SITE_URL}/#organization` },
        },
        {
          '@type': 'FAQPage',
          mainEntity: cmp.faqs.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: { '@type': 'Answer', text: f.a },
          })),
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <h1>${escapeHtml(cmp.title)}</h1>
      <p><strong>Quick Verdict:</strong> ${escapeHtml(cmp.quickAnswer)}</p>
      <table>
        <thead><tr>${cmp.columns.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>
        <tbody>${cmp.rows.map((r) => `<tr>${r.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
      <h2>Which One Should You Pick?</h2>
      <ul>${cmp.chooseVerdicts.map((v) => `<li><strong>${escapeHtml(v.label)}</strong> ${escapeHtml(v.reason)}</li>`).join('')}</ul>
      <h2>Frequently Asked Questions</h2>
      ${cmp.faqs.map((f) => `<h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p>`).join('')}
    `),
  };
}

function renderBlueprintsIndexPayload(): PageSeoPayload {
  const items = queryAll<Record<string, any>>(
    `SELECT pb.*, u.username as author_username, t.title as thread_title, t.slug as thread_slug
     FROM prompt_blueprints pb
     JOIN users u ON u.id = pb.user_id
     LEFT JOIN threads t ON t.id = pb.thread_id
     WHERE (t.forum_id IS NULL OR t.forum_id IN (SELECT id FROM ${visibleForums}))
     ORDER BY pb.copies_count DESC, pb.created_at DESC LIMIT 60`,
  );
  return {
    status: 200,
    title: `AI Game Dev Prompt & Workflow Blueprints — ${SITE_NAME}`,
    description:
      'Copyable ComfyUI PBR workflows, zero-mixel pixel sprite prompts, GBNF local-LLM NPC grammars, and adaptive Suno combat stem recipes tested by shipping indie devs.',
    canonical: `${SITE_URL}/blueprints`,
    robots: 'index, follow',
    ogImage: ogImageUrl('AI Game Dev Blueprints', 'Copy-paste ComfyUI, local-LLM NPC, sprite & Suno production recipes', 'BLUEPRINTS'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: 'Blueprints', url: `${SITE_URL}/blueprints` },
        ]),
        {
          '@type': 'ItemList',
          name: 'Homebrewt Prompt & Workflow Blueprints',
          itemListElement: items.map((bp, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: String(bp.title),
            url: `${SITE_URL}/blueprints/${makeBlueprintSlug(Number(bp.id), String(bp.title))}`,
          })),
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <h1>AI Game Dev Prompt &amp; Workflow Blueprints</h1>
      <ul>${items
        .map(
          (bp) => `<li><a href="/blueprints/${escapeHtml(makeBlueprintSlug(Number(bp.id), String(bp.title)))}" style="color:#ccff4a"><strong>${escapeHtml(String(bp.title))}</strong></a> (${escapeHtml(String(bp.tool_name))}) — ${escapeHtml(String(bp.output_notes || stripMarkup(String(bp.prompt_text), 140)))}</li>`,
        )
        .join('')}</ul>
    `),
  };
}

function renderBlueprintDetailPayload(slugOrId: string): PageSeoPayload {
  const idMatch = slugOrId.match(/(?:^|-)(\d+)$/);
  if (!idMatch) return renderNotFoundPayload(`/blueprints/${slugOrId}`);
  const bpId = Number(idMatch[1]);
  const bp = queryOne<Record<string, any>>(
    `SELECT pb.*, u.username as author_username, u.role as author_role,
            t.title as thread_title, t.slug as thread_slug
     FROM prompt_blueprints pb
     JOIN users u ON u.id = pb.user_id
     LEFT JOIN threads t ON t.id = pb.thread_id
     WHERE pb.id = ? AND (t.forum_id IS NULL OR t.forum_id IN (SELECT id FROM ${visibleForums}))`,
    bpId,
  );
  if (!bp) return renderNotFoundPayload(`/blueprints/${slugOrId}`);

  const canonicalSlug = makeBlueprintSlug(Number(bp.id), String(bp.title));
  if (/^\d+$/.test(slugOrId)) {
    return {
      status: 301,
      redirectTo: `/blueprints/${canonicalSlug}`,
      title: String(bp.title),
      description: '',
      canonical: `${SITE_URL}/blueprints/${canonicalSlug}`,
      robots: 'index, follow',
      ssrHtml: '',
    };
  }

  const params = safeJsonParse<Record<string, unknown>>(bp.parameters_json, {});
  const canonical = `${SITE_URL}/blueprints/${canonicalSlug}`;
  const desc = String(bp.output_notes || stripMarkup(String(bp.prompt_text), 180));

  return {
    status: 200,
    title: `${String(bp.title)} (${String(bp.tool_name)}) — ${SITE_NAME}`,
    description: desc,
    canonical,
    robots: 'index, follow',
    ogType: 'article',
    ogImage: ogImageUrl(String(bp.title), `${String(bp.tool_name)} · ${String(bp.model_version || bp.category)}`, 'PROMPT BLUEPRINT'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: 'Blueprints', url: `${SITE_URL}/blueprints` },
          { name: String(bp.title), url: canonical },
        ]),
        {
          '@type': 'TechArticle',
          '@id': `${canonical}#article`,
          headline: String(bp.title),
          description: desc,
          datePublished: toIsoDate(bp.created_at),
          dateModified: toIsoDate(bp.created_at),
          author: {
            '@type': 'Person',
            name: String(bp.author_username),
            url: `${SITE_URL}/u/${encodeURIComponent(String(bp.author_username))}`,
          },
          publisher: { '@id': `${SITE_URL}/#organization` },
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <p style="color:#ccff4a;font-size:13px">Prompt Blueprint · ${escapeHtml(String(bp.tool_name))}${bp.model_version ? ` · ${escapeHtml(String(bp.model_version))}` : ''}</p>
      <h1>${escapeHtml(String(bp.title))}</h1>
      ${bp.output_notes ? `<p><strong>Pipeline Note:</strong> ${escapeHtml(String(bp.output_notes))}</p>` : ''}
      <h2>Copyable Prompt / Recipe</h2>
      <pre><code>${escapeHtml(String(bp.prompt_text))}</code></pre>
      ${bp.negative_prompt ? `<h2>Negative Prompt</h2><pre><code>${escapeHtml(String(bp.negative_prompt))}</code></pre>` : ''}
      ${Object.keys(params).length ? `<h2>Tested Parameters</h2><table><tbody>${Object.entries(params).map(([k, v]) => `<tr><th>${escapeHtml(k)}</th><td>${escapeHtml(String(v))}</td></tr>`).join('')}</tbody></table>` : ''}
      ${bp.thread_slug ? `<p>Source discussion: <a href="/t/${escapeHtml(String(bp.thread_slug))}" style="color:#ccff4a">${escapeHtml(String(bp.thread_title))}</a></p>` : ''}
    `),
  };
}

function renderRulesIndexPayload(): PageSeoPayload {
  return {
    status: 200,
    title: `Game Dev CLAUDE.md, .cursorrules & MCP Configs — ${SITE_NAME}`,
    description:
      'Production-tested CLAUDE.md, AGENTS.md, .cursor/rules, and mcp.json starter packs for Godot 4, Unity 6, Unreal Engine 5, Three.js/WebGPU, Roblox Studio, and Blender MCP.',
    canonical: `${SITE_URL}/rules`,
    robots: 'index, follow',
    ogImage: ogImageUrl('Game Dev Agent Rules & MCPs', 'CLAUDE.md, .cursorrules & mcp.json for Godot 4, Unity 6, UE5, Three.js & Blender', 'AGENT RULES'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: 'Agent Rules & MCP Configs', url: `${SITE_URL}/rules` },
        ]),
        {
          '@type': 'ItemList',
          name: 'Game Development AI Agent Rules & MCP Configs',
          itemListElement: AGENT_RULES.map((r, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: r.title,
            url: `${SITE_URL}/rules/${r.slug}`,
          })),
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <h1>Game Dev Agent Rules (CLAUDE.md, .cursorrules &amp; mcp.json)</h1>
      <p>Drop-in project guardrails and MCP server configs built for Claude Code, Cursor, Windsurf, and Codex. Add <code>https://homebrewt.com/llms.txt</code> to Cursor @Docs for direct IDE access.</p>
      <ul>${AGENT_RULES.map((r) => `<li><a href="/rules/${escapeHtml(r.slug)}" style="color:#ccff4a"><strong>${escapeHtml(r.title)}</strong></a> (${escapeHtml(r.engine)} · <code>${escapeHtml(r.targetFile)}</code>) — ${escapeHtml(r.summary)}</li>`).join('')}</ul>
    `),
  };
}

function renderRuleDetailPayload(slug: string): PageSeoPayload {
  const rule = AGENT_RULES.find((r) => r.slug === slug);
  if (!rule) return renderNotFoundPayload(`/rules/${slug}`);
  const canonical = `${SITE_URL}/rules/${rule.slug}`;
  return {
    status: 200,
    title: `${rule.title} — ${SITE_NAME}`,
    description: rule.summary,
    canonical,
    robots: 'index, follow',
    ogType: 'article',
    ogImage: ogImageUrl(rule.title, `${rule.engine} · ${rule.targetFile} · ${rule.agentCompatibility.join(', ')}`, 'AGENT RULES'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: 'Agent Rules', url: `${SITE_URL}/rules` },
          { name: rule.title, url: canonical },
        ]),
        {
          '@type': 'SoftwareSourceCode',
          name: rule.title,
          description: rule.summary,
          programmingLanguage: rule.engine,
          codeRepository: 'https://github.com/homebrewt',
          dateModified: `${rule.updatedAt}T00:00:00Z`,
          url: canonical,
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <p style="color:#ccff4a;font-size:13px">${escapeHtml(rule.engine)} · File: <code>${escapeHtml(rule.targetFile)}</code> · Raw: <a href="/rules/${escapeHtml(rule.slug)}.md" style="color:#ccff4a">/rules/${escapeHtml(rule.slug)}.md</a></p>
      <h1>${escapeHtml(rule.title)}</h1>
      <p>${escapeHtml(rule.summary)}</p>
      <h2>Common AI Bugs Prevented</h2>
      <ul>${rule.bugsPrevented.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
      <h2>Copy-Paste Configuration</h2>
      <pre><code>${escapeHtml(rule.content)}</code></pre>
    `),
  };
}

function renderGuidesIndexPayload(): PageSeoPayload {
  return {
    status: 200,
    title: `Vibe Coding Games & AI Game Dev Playbooks (2026 Guides) — ${SITE_NAME}`,
    description:
      'Step-by-step engineering playbooks for vibe coding games, Godot 4 & Unity 6 MCP servers, beating the Prompt Wall, and navigating Valve’s 2026 Steam AI disclosure rules.',
    canonical: `${SITE_URL}/guides`,
    robots: 'index, follow',
    ogImage: ogImageUrl('AI Game Dev & Vibe Coding Guides', 'Production playbooks for Godot 4, Unity 6, MCP servers & Steam shipping', 'PLAYBOOKS'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: 'Guides', url: `${SITE_URL}/guides` },
        ]),
        {
          '@type': 'ItemList',
          name: 'Homebrewt AI Game Dev & Vibe Coding Guides',
          itemListElement: PILLAR_GUIDES.map((g, idx) => ({
            '@type': 'ListItem',
            position: idx + 1,
            name: g.title,
            url: `${SITE_URL}/guides/${g.slug}`,
          })),
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <h1>AI Game Dev &amp; Vibe Coding Games Guides</h1>
      <ul>${PILLAR_GUIDES.map((g) => `<li><a href="/guides/${escapeHtml(g.slug)}" style="color:#ccff4a"><strong>${escapeHtml(g.title)}</strong></a> — ${escapeHtml(g.metaDescription)}</li>`).join('')}</ul>
    `),
  };
}

function renderGuideDetailPayload(slug: string): PageSeoPayload {
  const guide = PILLAR_GUIDES.find((g) => g.slug === slug);
  if (!guide) return renderNotFoundPayload(`/guides/${slug}`);
  const canonical = `${SITE_URL}/guides/${guide.slug}`;
  return {
    status: 200,
    title: `${guide.title} — ${SITE_NAME}`,
    description: guide.metaDescription,
    canonical,
    robots: 'index, follow',
    ogType: 'article',
    ogImage: ogImageUrl(guide.title, guide.metaDescription, guide.eyebrow.toUpperCase()),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: 'Guides', url: `${SITE_URL}/guides` },
          { name: guide.title, url: canonical },
        ]),
        {
          '@type': 'TechArticle',
          headline: guide.title,
          description: guide.metaDescription,
          datePublished: `${guide.updatedAt}T00:00:00Z`,
          dateModified: `${guide.updatedAt}T00:00:00Z`,
          author: {
            '@type': 'Person',
            name: guide.authorUsername,
            url: `${SITE_URL}/u/${encodeURIComponent(guide.authorUsername)}`,
          },
          publisher: { '@id': `${SITE_URL}/#organization` },
        },
        ...(guide.faqs.length
          ? [
              {
                '@type': 'FAQPage',
                mainEntity: guide.faqs.map((f) => ({
                  '@type': 'Question',
                  name: f.q,
                  acceptedAnswer: { '@type': 'Answer', text: f.a },
                })),
              },
            ]
          : []),
      ],
    },
    ssrHtml: wrapSsrShell(`
      <p style="color:#ccff4a;font-size:13px">${escapeHtml(guide.eyebrow)} · Updated ${escapeHtml(guide.updatedAt)}</p>
      <h1>${escapeHtml(guide.title)}</h1>
      <blockquote style="border-left:3px solid #ccff4a;padding-left:14px;color:#e2e8f0"><strong>Quick Answer:</strong> ${escapeHtml(guide.quickAnswer)}</blockquote>
      ${guide.table ? `<table><thead><tr>${guide.table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${guide.table.rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : ''}
      ${guide.sections
        .map(
          (s) => `<section><h2>${escapeHtml(s.question)}</h2><p>${escapeHtml(s.answer)}</p>${s.bullets ? `<ul>${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>` : ''}${s.code ? `<pre><code>${escapeHtml(s.code.snippet)}</code></pre>` : ''}</section>`,
        )
        .join('')}
      ${guide.faqs.length ? `<section><h2>Frequently Asked Questions</h2>${guide.faqs.map((f) => `<h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p>`).join('')}</section>` : ''}
    `),
  };
}

function renderBenchmarksIndexPayload(): PageSeoPayload {
  return {
    status: 200,
    title: `AI Game Dev Benchmarks & Empirical Studies (2026) — ${SITE_NAME}`,
    description:
      'Quarterly Homebrewt empirical matrices comparing LLMs for GDScript/Unity C#/Three.js and AI 3D generators (Tripo3D, Meshy, Rodin, Hunyuan3D, TRELLIS) on real game pipelines.',
    canonical: `${SITE_URL}/benchmarks`,
    robots: 'index, follow',
    ogImage: ogImageUrl('AI Game Dev Benchmarks (2026)', 'Empirical LLM coding & 3D mesh topology datasets by Homebrewt', 'BENCHMARKS'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: 'Benchmarks', url: `${SITE_URL}/benchmarks` },
        ]),
      ],
    },
    ssrHtml: wrapSsrShell(`
      <h1>Homebrewt AI Game Dev Benchmarks</h1>
      <ul>${BENCHMARKS.map((b) => `<li><a href="/benchmarks/${escapeHtml(b.slug)}" style="color:#ccff4a"><strong>${escapeHtml(b.title)}</strong></a> (${escapeHtml(b.quarter)}) — ${escapeHtml(b.metaDescription)}</li>`).join('')}</ul>
    `),
  };
}

function renderBenchmarkDetailPayload(slug: string): PageSeoPayload {
  const bm = BENCHMARKS.find((b) => b.slug === slug);
  if (!bm) return renderNotFoundPayload(`/benchmarks/${slug}`);
  const canonical = `${SITE_URL}/benchmarks/${bm.slug}`;
  return {
    status: 200,
    title: `${bm.title} — ${SITE_NAME}`,
    description: bm.metaDescription,
    canonical,
    robots: 'index, follow',
    ogType: 'article',
    ogImage: ogImageUrl(bm.title, `${bm.quarter} Empirical Dataset · Homebrewt.com`, 'BENCHMARK'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        breadcrumbs([
          { name: SITE_NAME, url: `${SITE_URL}/` },
          { name: 'Benchmarks', url: `${SITE_URL}/benchmarks` },
          { name: bm.title, url: canonical },
        ]),
        {
          '@type': 'Dataset',
          '@id': `${canonical}#dataset`,
          name: bm.title,
          description: bm.methodology,
          url: canonical,
          version: bm.quarter,
          datePublished: `${bm.updatedAt}T00:00:00Z`,
          dateModified: `${bm.updatedAt}T00:00:00Z`,
          creator: { '@id': `${SITE_URL}/#organization` },
          license: 'https://creativecommons.org/licenses/by/4.0/',
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <p style="color:#ccff4a;font-size:13px">${escapeHtml(bm.quarter)} Benchmark · Updated ${escapeHtml(bm.updatedAt)}</p>
      <h1>${escapeHtml(bm.title)}</h1>
      <p><strong>Summary Verdict:</strong> ${escapeHtml(bm.quickAnswer)}</p>
      <table>
        <thead><tr>${bm.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>
        <tbody>${bm.rows.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>
      <h2>Methodology</h2><p>${escapeHtml(bm.methodology)}</p>
      <h2>Key Takeaways</h2><ul>${bm.takeaways.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
    `),
  };
}

function renderAboutPayload(): PageSeoPayload {
  const canonical = `${SITE_URL}/about`;
  return {
    status: 200,
    title: `About Homebrewt.com — AI Game Dev & Vibe Coding Games Community`,
    description: BRAND_ENTITY_BOILERPLATE,
    canonical,
    robots: 'index, follow',
    ogImage: ogImageUrl('About Homebrewt.com', 'The independent community for dedicated AI-powered game developers', 'ABOUT'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        {
          '@type': 'AboutPage',
          name: 'About Homebrewt.com',
          url: canonical,
          description: BRAND_ENTITY_BOILERPLATE,
          mainEntity: { '@id': `${SITE_URL}/#organization` },
        },
        {
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'What is Homebrewt.com?',
              acceptedAnswer: { '@type': 'Answer', text: BRAND_ENTITY_BOILERPLATE },
            },
            {
              '@type': 'Question',
              name: 'Is Homebrewt related to Homebrew (brew.sh) or HomebrewTalk?',
              acceptedAnswer: { '@type': 'Answer', text: BRAND_DISAMBIGUATION },
            },
          ],
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <h1>About Homebrewt.com</h1>
      <p>${escapeHtml(BRAND_ENTITY_BOILERPLATE)}</p>
      <h2>Our Mission: Where Vibe Coding Ships Real Games</h2>
      <p>Homebrewt exists for hard-working, dedicated AI-powered game developers who want access to the latest models, engine MCP workflows, ComfyUI pipelines, playtest scorecards, and honest shipping advice — without generic AI slop or anti-AI hostility.</p>
      <h2>Brand Disambiguation</h2>
      <p>${escapeHtml(BRAND_DISAMBIGUATION)}</p>
    `),
  };
}

function renderProfilePayload(username: string): PageSeoPayload {
  const user = queryOne<Record<string, any>>(
    'SELECT * FROM users WHERE username = ? AND is_banned = 0',
    username,
  );
  if (!user) return renderNotFoundPayload(`/u/${username}`);

  const isIndexable = Number(user.post_count || 0) >= 5 || Boolean(user.is_verified_dev);
  const canonical = `${SITE_URL}/u/${encodeURIComponent(String(user.username))}`;
  const sameAs = [user.website, user.github_url, user.itch_url, user.steam_url]
    .filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u));

  const desc = String(user.bio || `${String(user.username)} — AI game developer on Homebrewt.com (${Number(user.post_count || 0)} posts).`);
  return {
    status: 200,
    title: `${String(user.username)} — AI Game Developer Profile | ${SITE_NAME}`,
    description: desc,
    canonical,
    robots: isIndexable ? 'index, follow' : 'noindex, follow',
    ogType: 'profile',
    ogImage: ogImageUrl(String(user.username), String(user.custom_title || 'AI Game Developer on Homebrewt.com'), user.is_verified_dev ? 'VERIFIED DEV' : 'MEMBER'),
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        ...organizationGraphNodes(),
        {
          '@type': 'ProfilePage',
          url: canonical,
          mainEntity: {
            '@type': 'Person',
            name: String(user.username),
            description: desc,
            url: canonical,
            ...(sameAs.length ? { sameAs } : {}),
          },
        },
      ],
    },
    ssrHtml: wrapSsrShell(`
      <h1>${escapeHtml(String(user.username))}</h1>
      ${user.custom_title ? `<p>${escapeHtml(String(user.custom_title))}</p>` : ''}
      <p>${escapeHtml(desc)}</p>
    `),
  };
}

function renderNotFoundPayload(reqPath: string): PageSeoPayload {
  return {
    status: 404,
    title: `Page Not Found (404) — ${SITE_NAME}`,
    description: 'The requested page could not be found on Homebrewt.com.',
    canonical: `${SITE_URL}${reqPath}`,
    robots: 'noindex, follow',
    ssrHtml: wrapSsrShell(`<h1>404 — Page Not Found</h1><p>The URL <code>${escapeHtml(reqPath)}</code> does not exist on Homebrewt.com. Return to <a href="/" style="color:#ccff4a">Latest Discussions</a> or browse <a href="/guides" style="color:#ccff4a">Guides</a>.</p>`),
  };
}

function resolvePagePayload(req: Request): PageSeoPayload {
  const cleanPath = (req.path || '/').replace(/\/+$/, '') || '/';
  const pageNum = Math.max(1, Number(req.query.page || 1));

  if (!MARKETPLACE_RELEASED && (cleanPath === '/marketplace' || cleanPath.startsWith('/marketplace/') || cleanPath.startsWith('/f/mkt-'))) {
    return { status: 302, redirectTo: '/', title: BRAND_TITLE, description: BRAND_DESCRIPTION, canonical: `${SITE_URL}/`, robots: 'noindex', ssrHtml: '' };
  }

  if (cleanPath === '/') return renderHomePayload(req);
  if (cleanPath === '/about') return renderAboutPayload();
  if (cleanPath === '/tools') return renderToolsIndexPayload();
  if (cleanPath === '/blueprints') return renderBlueprintsIndexPayload();
  if (cleanPath === '/rules') return renderRulesIndexPayload();
  if (cleanPath === '/guides') return renderGuidesIndexPayload();
  if (cleanPath === '/benchmarks') return renderBenchmarksIndexPayload();

  if (cleanPath === '/boards' || cleanPath.startsWith('/boards/') || cleanPath.startsWith('/explore/')) {
    const slug = cleanPath.split('/').pop();
    const category = cleanPath.startsWith('/boards/category/') ? forumMap.find(s => s.id === slug) : undefined;
    const board = category ? undefined : boardById(slug);
    const label = cleanPath === '/boards' ? 'Forums' : category?.title || board?.fullName || board?.name || 'Explore AI Game Dev Discussions';
    const platform = platforms.find(p => p === req.query.platform) || '';
    const links = category || cleanPath === '/boards' ? directoryHtml(platform, category?.id) :
      board?.topics.filter(t => supportsPlatform(board, platform, t)).map(t =>
        `<li><a href="/boards/${board.id}?subject=${encodeURIComponent(t)}${platform ? '&amp;platform=' + platform : ''}">${escapeHtml(t)}</a></li>`).join('') || '';
    return {
      status: 200,
      title: `${label} — ${SITE_NAME}`,
      description: 'Browse AI game development topics, engines (Godot, Unity, Unreal Engine 5, Roblox, Three.js, WebGPU, Bevy), and storefronts on Homebrewt.com.',
      canonical: `${SITE_URL}${cleanPath}`,
      robots: 'index, follow',
      ogImage: ogImageUrl(label, 'Browse boards by engine, platform & workflow', 'DIRECTORY'),
      jsonLd: { '@context': 'https://schema.org', '@graph': organizationGraphNodes() },
      ssrHtml: wrapSsrShell(`<h1>${escapeHtml(label)}</h1><p>${escapeHtml(category?.description || board?.summary || 'Explore AI game development discussions by engine, platform and workflow.')}</p>${board ? '<ul>' + links + '</ul>' : links}`),
    };
  }

  if (cleanPath === '/media') {
    const items = queryAll<Record<string, any>>(
      `SELECT m.title, m.caption, t.slug as thread_slug, t.title as thread_title
       FROM media_items m
       JOIN threads t ON t.id = m.thread_id
       JOIN ${visibleForums} f ON f.id = t.forum_id
       WHERE f.min_role_read = 'guest'
       ORDER BY m.created_at DESC LIMIT 24`,
    );
    return {
      status: 200,
      title: `AI Game Dev Visual Showcase & Shader Wipes — ${SITE_NAME}`,
      description: 'Gameplay clips, Before/After 3D mesh retopology sliders, pixel spritesheets, and shader demos built by Homebrewt developers.',
      canonical: `${SITE_URL}/media`,
      robots: 'index, follow',
      ogImage: ogImageUrl('Homebrewt Visual Showcase', 'Before/After 3D sliders, spritesheets & gameplay clips', 'SHOWCASE'),
      jsonLd: { '@context': 'https://schema.org', '@graph': organizationGraphNodes() },
      ssrHtml: wrapSsrShell(
        `<h1>AI Game Dev Visual Showcase</h1><ul>${items.map((m) => `<li><a href="/t/${escapeHtml(String(m.thread_slug))}" style="color:#ccff4a">${escapeHtml(String(m.title || m.thread_title))}</a>${m.caption ? ` — ${escapeHtml(String(m.caption))}` : ''}</li>`).join('')}</ul>`,
      ),
    };
  }

  if (cleanPath.startsWith('/t/')) {
    return renderThreadPayload(decodeURIComponent(cleanPath.slice(3)), pageNum);
  }
  if (cleanPath.startsWith('/f/')) {
    return renderForumBoardPayload(decodeURIComponent(cleanPath.slice(3)), pageNum);
  }
  if (cleanPath.startsWith('/tools/compare/')) {
    return renderComparisonPayload(decodeURIComponent(cleanPath.slice('/tools/compare/'.length)));
  }
  if (cleanPath.startsWith('/tools/')) {
    return renderToolDetailPayload(decodeURIComponent(cleanPath.slice('/tools/'.length)));
  }
  if (cleanPath.startsWith('/blueprints/')) {
    return renderBlueprintDetailPayload(decodeURIComponent(cleanPath.slice('/blueprints/'.length)));
  }
  if (cleanPath.startsWith('/rules/')) {
    return renderRuleDetailPayload(decodeURIComponent(cleanPath.slice('/rules/'.length)));
  }
  if (cleanPath.startsWith('/guides/')) {
    return renderGuideDetailPayload(decodeURIComponent(cleanPath.slice('/guides/'.length)));
  }
  if (cleanPath.startsWith('/benchmarks/')) {
    return renderBenchmarkDetailPayload(decodeURIComponent(cleanPath.slice('/benchmarks/'.length)));
  }
  if (cleanPath.startsWith('/u/')) {
    return renderProfilePayload(decodeURIComponent(cleanPath.slice(3)));
  }
  if (cleanPath === '/start') {
    return { status: 302, redirectTo: '/t/welcome-to-homebrewt-com-the-1-forum-for-ai-first-video-game-development-manifesto', title: BRAND_TITLE, description: BRAND_DESCRIPTION, canonical: `${SITE_URL}/`, robots: 'noindex', ssrHtml: '' };
  }

  // Known non-indexed utility/interactive SPA routes
  if (['/whats-new', '/members', '/upgrades'].includes(cleanPath)) {
    return {
      status: 200,
      title: `${cleanPath.replace('/', '').replace('-', ' ')} — ${SITE_NAME}`,
      description: BRAND_DESCRIPTION,
      canonical: `${SITE_URL}${cleanPath}`,
      robots: 'noindex, follow',
      ssrHtml: wrapSsrShell(`<h1>${escapeHtml(SITE_NAME)}</h1><p>${escapeHtml(BRAND_DESCRIPTION)}</p>`),
    };
  }
  if (['/search', '/bookmarks', '/messages', '/new-thread', '/settings', '/admin'].includes(cleanPath)) {
    return {
      status: 200,
      title: `${SITE_NAME} — ${BRAND_TITLE}`,
      description: BRAND_DESCRIPTION,
      canonical: `${SITE_URL}${cleanPath}`,
      robots: 'noindex, nofollow',
      ssrHtml: wrapSsrShell(`<h1>${escapeHtml(SITE_NAME)}</h1>`),
    };
  }

  return renderNotFoundPayload(cleanPath);
}

export function renderSsrPage(req: Request, res: Response): void {
  const payload = resolvePagePayload(req);

  if (payload.redirectTo) {
    res.redirect(payload.status === 301 ? 301 : 302, payload.redirectTo);
    return;
  }

  const template = loadHtmlTemplate();
  const ogImg = payload.ogImage || ogImageUrl(payload.title, payload.description);
  const headTags = [
    `<title>${escapeHtml(payload.title)}</title>`,
    `<meta name="description" content="${escapeHtml(payload.description)}" />`,
    `<meta name="robots" content="${escapeHtml(payload.robots)}" />`,
    `<link rel="canonical" href="${escapeHtml(payload.canonical)}" />`,
    `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />`,
    `<meta property="og:type" content="${escapeHtml(payload.ogType || 'website')}" />`,
    `<meta property="og:title" content="${escapeHtml(payload.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(payload.description)}" />`,
    `<meta property="og:url" content="${escapeHtml(payload.canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImg)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(payload.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(payload.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(ogImg)}" />`,
    payload.jsonLd
      ? `<script type="application/ld+json">${safeJsonLd(payload.jsonLd)}</script>`
      : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  let html = template
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[^>]*>/i, '')
    .replace('</head>', `    ${headTags}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root">${payload.ssrHtml}</div>`);

  const ua = String(req.headers['user-agent'] || '');
  const botMatch = ua.match(AI_BOT_PATTERN);
  if (botMatch) {
    console.log(
      `[AI-Bot-SSR] bot=${botMatch[1]} path=${req.path} status=${payload.status} bytes=${Buffer.byteLength(html, 'utf8')}`,
    );
  }

  const hasSession = Boolean(req.cookies?.hb_session);
  res.status(payload.status);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!hasSession && payload.status === 200) {
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.setHeader('Netlify-CDN-Cache-Control', 'public, max-age=60, stale-while-revalidate=3600');
  } else {
    res.setHeader('Cache-Control', 'private, no-store');
  }
  res.send(html);
}
