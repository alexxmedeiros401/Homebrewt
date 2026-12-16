import { createHash } from 'node:crypto';
import { db, queryAll, queryOne } from './db.ts';
import { hasRoleAccess } from './ranks.ts';
import { publicPost, visibleForums } from './visibility.ts';
import { forumMap } from '../../shared/forum-map.ts';
import { guideSlug, guideTitle } from '../../shared/discussions.ts';
import { getLanguageMeta, isSupportedLang, type LangCode } from '../../shared/languages.ts';
import type { UserRole } from '../../shared/types.ts';

export type TranslationEntityType =
  | 'thread_title'
  | 'post'
  | 'thread_preview'
  | 'poll_question'
  | 'poll_option'
  | 'catalog';

export interface TranslationRequestItem {
  entity_type: TranslationEntityType;
  entity_id: string;
}

export interface TranslationOutput {
  text: string;
  source_lang: string;
  same_language: boolean;
  cached: boolean;
}

export const DEFAULT_GEMINI_MODEL = 'gemini-3.1-flash-lite';
const MAX_BATCH_ITEMS = 30;
const MAX_ITEM_CHARS = 8000;
const MAX_UNCACHED_ITEMS_PER_WINDOW = 90;
const MAX_UNCACHED_CHARS_PER_WINDOW = 90000;
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

const VALID_TYPES = new Set<TranslationEntityType>([
  'thread_title',
  'post',
  'thread_preview',
  'poll_question',
  'poll_option',
  'catalog',
]);

// Build a deterministic lookup table for forum directory catalog strings so
// only real Homebrewt categories, boards, and topic pills can be translated.
const CATALOG_STRINGS = new Map<string, string>();
for (const cat of forumMap) {
  CATALOG_STRINGS.set(`cat:${cat.id}:title`, cat.title);
  if (cat.description) CATALOG_STRINGS.set(`cat:${cat.id}:desc`, cat.description);
  for (const board of cat.boards) {
    CATALOG_STRINGS.set(`board:${board.id}:name`, board.name);
    if (board.fullName) CATALOG_STRINGS.set(`board:${board.id}:full`, board.fullName);
    if (board.summary) CATALOG_STRINGS.set(`board:${board.id}:summary`, board.summary);
    board.topics.forEach((topic, idx) => {
      CATALOG_STRINGS.set(`topic:${board.id}:${idx}`, topic);
    });
  }
}

export function translationModel(): string {
  return process.env.GEMINI_TRANSLATE_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export function isTranslationConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function contentHash(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 24);
}

export function itemKey(entityType: TranslationEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}

// Protect fenced code blocks so GDScript, C#, WGSL, Rust, JSON, etc. stay 100% verbatim.
export function protectCodeBlocks(input: string): { masked: string; blocks: string[] } {
  const blocks: string[] = [];
  const masked = input.replace(/```[\s\S]*?```/g, (match) => {
    const idx = blocks.push(match) - 1;
    return `[[HB_CODE_${idx}]]`;
  });
  return { masked, blocks };
}

export function restoreCodeBlocks(masked: string, blocks: string[]): string {
  if (!blocks.length) return masked;
  return masked.replace(/\[\[HB_CODE_(\d+)\]\]/g, (whole, idxStr) => {
    const idx = Number(idxStr);
    return idx >= 0 && idx < blocks.length ? blocks[idx] : whole;
  });
}

// Per-IP sliding window rate limiter for UNCACHED Gemini API calls only.
const ipWindows = new Map<string, { startedAt: number; items: number; chars: number }>();

export function resetTranslationRateLimits(): void {
  ipWindows.clear();
}

function checkAndRecordBudget(ip: string, itemCount: number, charCount: number): boolean {
  const now = Date.now();
  // Opportunistic cleanup to keep memory bounded
  if (ipWindows.size > 2000) {
    for (const [k, v] of ipWindows) {
      if (now - v.startedAt > RATE_WINDOW_MS) ipWindows.delete(k);
    }
  }
  const existing = ipWindows.get(ip);
  if (!existing || now - existing.startedAt > RATE_WINDOW_MS) {
    if (itemCount > MAX_UNCACHED_ITEMS_PER_WINDOW || charCount > MAX_UNCACHED_CHARS_PER_WINDOW) {
      return false;
    }
    ipWindows.set(ip, { startedAt: now, items: itemCount, chars: charCount });
    return true;
  }
  if (
    existing.items + itemCount > MAX_UNCACHED_ITEMS_PER_WINDOW ||
    existing.chars + charCount > MAX_UNCACHED_CHARS_PER_WINDOW
  ) {
    return false;
  }
  existing.items += itemCount;
  existing.chars += charCount;
  return true;
}

interface ResolvedEntity {
  key: string;
  entity_type: TranslationEntityType;
  entity_id: string;
  text: string;
  hash: string;
}

function resolveCanonicalText(
  item: TranslationRequestItem,
  viewerRole: UserRole | 'guest',
): string | null {
  const idStr = String(item.entity_id || '').trim();
  if (!idStr || idStr.length > 120) return null;

  if (item.entity_type === 'catalog') {
    return CATALOG_STRINGS.get(idStr) ?? null;
  }

  if (item.entity_type === 'post') {
    if (!/^\d+$/.test(idStr)) return null;
    const row = queryOne<Record<string, any>>(
      `SELECT p.content, f.min_role_read
         FROM posts p
         JOIN threads t ON t.id = p.thread_id
         JOIN ${visibleForums} f ON f.id = t.forum_id
        WHERE p.id = ?`,
      Number(idStr),
    );
    if (!row || !hasRoleAccess(viewerRole, (row.min_role_read || 'guest') as UserRole | 'guest')) return null;
    return publicPost(String(row.content || '')).slice(0, MAX_ITEM_CHARS);
  }

  if (item.entity_type === 'thread_title') {
    if (!/^\d+$/.test(idStr)) return null;
    const row = queryOne<Record<string, any>>(
      `SELECT t.slug, t.title, f.min_role_read
         FROM threads t
         JOIN ${visibleForums} f ON f.id = t.forum_id
        WHERE t.id = ?`,
      Number(idStr),
    );
    if (!row || !hasRoleAccess(viewerRole, (row.min_role_read || 'guest') as UserRole | 'guest')) return null;
    const title = row.slug === guideSlug ? guideTitle : String(row.title || '');
    return title.slice(0, 500);
  }

  if (item.entity_type === 'thread_preview') {
    const match = /^(\d+):(first|latest)$/.exec(idStr);
    if (!match) return null;
    const threadId = Number(match[1]);
    const which = match[2];
    const row = queryOne<Record<string, any>>(
      `SELECT t.slug, f.min_role_read,
              substr(op.content, 1, 2400) AS first_content,
              substr(lp.content, 1, 2400) AS latest_content
         FROM threads t
         JOIN ${visibleForums} f ON f.id = t.forum_id
         JOIN posts op ON op.thread_id = t.id AND op.post_number = 1
         JOIN posts lp ON lp.id = coalesce(t.last_post_id, op.id)
        WHERE t.id = ?`,
      threadId,
    );
    if (!row || !hasRoleAccess(viewerRole, (row.min_role_read || 'guest') as UserRole | 'guest')) return null;
    if (which === 'first' && row.slug === guideSlug) {
      return 'Start with a one-room game, learn how sticky threads work and find your first playtest.';
    }
    const raw = which === 'first' ? String(row.first_content || '') : String(row.latest_content || '');
    return publicPost(raw).slice(0, 600);
  }

  if (item.entity_type === 'poll_question') {
    if (!/^\d+$/.test(idStr)) return null;
    const row = queryOne<Record<string, any>>(
      `SELECT p.question, f.min_role_read
         FROM polls p
         JOIN threads t ON t.id = p.thread_id
         JOIN ${visibleForums} f ON f.id = t.forum_id
        WHERE p.id = ?`,
      Number(idStr),
    );
    if (!row || !hasRoleAccess(viewerRole, (row.min_role_read || 'guest') as UserRole | 'guest')) return null;
    return String(row.question || '').slice(0, 500);
  }

  if (item.entity_type === 'poll_option') {
    if (!/^\d+$/.test(idStr)) return null;
    const row = queryOne<Record<string, any>>(
      `SELECT po.label, f.min_role_read
         FROM poll_options po
         JOIN polls p ON p.id = po.poll_id
         JOIN threads t ON t.id = p.thread_id
         JOIN ${visibleForums} f ON f.id = t.forum_id
        WHERE po.id = ?`,
      Number(idStr),
    );
    if (!row || !hasRoleAccess(viewerRole, (row.min_role_read || 'guest') as UserRole | 'guest')) return null;
    return String(row.label || '').slice(0, 300);
  }

  return null;
}

// In-flight deduplication per cache key so concurrent viewers share one Gemini call.
const inflight = new Map<string, Promise<TranslationOutput>>();

interface GeminiItemResult {
  id: string;
  translated_text: string;
  source_lang: string;
  same_language: boolean;
}

async function callGeminiBatch(
  entries: ResolvedEntity[],
  targetLang: LangCode,
): Promise<Map<string, GeminiItemResult>> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw Object.assign(new Error('Live post translation is not configured yet (missing GEMINI_API_KEY).'), {
      status: 503,
      code: 'TRANSLATION_UNCONFIGURED',
    });
  }

  const meta = getLanguageMeta(targetLang);
  const model = translationModel();
  const protectedEntries = entries.map((e) => {
    const { masked, blocks } = protectCodeBlocks(e.text);
    return { entity: e, masked, blocks };
  });

  const payloadItems = protectedEntries.map(({ entity, masked }) => ({
    id: entity.key,
    text: masked,
  }));

  const systemInstruction = [
    `You are the built-in translator for Homebrewt.com, an AI-first video game development forum.`,
    `Translate every item in the JSON array into natural, idiomatic ${meta.name} (${meta.nativeName}, ISO code "${targetLang}").`,
    `Rules:`,
    `1. Preserve EVERY placeholder token like [[HB_CODE_0]] EXACTLY as written — never alter, translate, or remove it.`,
    `2. Preserve Markdown syntax (**, *, #, lists, links), BBCode tags ([QUOTE=...], [/QUOTE], [SPOILER=...], [/SPOILER], [CALLOUT], [/CALLOUT]), inline \`code\`, URLs, and @usernames.`,
    `3. Keep proper nouns, game engines, and AI tool/model names untranslated when developers use them globally (e.g., Unity, Unreal Engine, Godot, Bevy, Three.js, WebGPU, Phaser, Claude, Gemini, GPT, DeepSeek, Cursor, ComfyUI, LoRA, Tripo, Meshy, Kling, ElevenLabs, T3 Code, Steam, itch.io, Homebrewt.com).`,
    `4. Detect the primary source language as a 2-letter ISO 639-1 code (e.g. "en", "es", "ja", "zh").`,
    `5. If an item is ALREADY written in ${meta.name} ("${targetLang}"), set same_language=true and return the original text unchanged.`,
    `6. Return ONLY a JSON array with one object per input item using the exact input "id".`,
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [
        {
          role: 'user',
          parts: [{ text: JSON.stringify(payloadItems) }],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              id: { type: 'STRING' },
              translated_text: { type: 'STRING' },
              source_lang: { type: 'STRING' },
              same_language: { type: 'BOOLEAN' },
            },
            required: ['id', 'translated_text', 'source_lang', 'same_language'],
          },
        },
      },
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    console.error('[Translate Gemini Error]', res.status, errBody.slice(0, 400));
    throw Object.assign(
      new Error(
        res.status === 429
          ? 'Translation service is temporarily busy. Please try again in a moment.'
          : 'Translation service request failed.',
      ),
      { status: res.status === 429 ? 429 : 502 },
    );
  }

  const body = (await res.json()) as any;
  const rawJson = body?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    throw Object.assign(new Error('Translation service returned an empty response.'), { status: 502 });
  }

  let parsed: any[];
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw Object.assign(new Error('Translation service returned invalid JSON.'), { status: 502 });
  }
  if (!Array.isArray(parsed)) {
    throw Object.assign(new Error('Translation service returned unexpected format.'), { status: 502 });
  }

  const byId = new Map(protectedEntries.map((p) => [p.entity.key, p]));
  const results = new Map<string, GeminiItemResult>();

  for (const row of parsed) {
    if (!row || typeof row.id !== 'string') continue;
    const entry = byId.get(row.id);
    if (!entry) continue;
    const same = Boolean(row.same_language);
    const translatedRaw = typeof row.translated_text === 'string' && row.translated_text.trim()
      ? row.translated_text
      : entry.masked;
    const restored = same ? entry.entity.text : restoreCodeBlocks(translatedRaw, entry.blocks);
    const sourceLang = typeof row.source_lang === 'string' && /^[a-z]{2,3}$/i.test(row.source_lang.trim())
      ? row.source_lang.trim().toLowerCase()
      : 'auto';
    results.set(row.id, {
      id: row.id,
      translated_text: restored,
      source_lang: sourceLang,
      same_language: same,
    });
  }

  return results;
}

export async function translateEntitiesBatch(opts: {
  targetLang: string;
  items: TranslationRequestItem[];
  viewerRole: UserRole | 'guest';
  clientIp: string;
}): Promise<{
  target_lang: LangCode;
  configured: boolean;
  model: string;
  translations: Record<string, TranslationOutput>;
  skipped: string[];
}> {
  if (!isSupportedLang(opts.targetLang)) {
    throw Object.assign(new Error('Unsupported target language.'), { status: 400 });
  }
  const targetLang: LangCode = opts.targetLang;

  if (!Array.isArray(opts.items) || opts.items.length === 0) {
    return {
      target_lang: targetLang,
      configured: isTranslationConfigured(),
      model: translationModel(),
      translations: {},
      skipped: [],
    };
  }

  const deduped = new Map<string, TranslationRequestItem>();
  for (const raw of opts.items.slice(0, MAX_BATCH_ITEMS)) {
    if (!raw || !VALID_TYPES.has(raw.entity_type)) continue;
    const id = String(raw.entity_id || '').trim();
    if (!id) continue;
    deduped.set(itemKey(raw.entity_type, id), { entity_type: raw.entity_type, entity_id: id });
  }

  const resolved: ResolvedEntity[] = [];
  const skipped: string[] = [];

  for (const [k, item] of deduped) {
    const text = resolveCanonicalText(item, opts.viewerRole);
    if (!text || !text.trim()) {
      skipped.push(k);
      continue;
    }
    resolved.push({
      key: k,
      entity_type: item.entity_type,
      entity_id: item.entity_id,
      text,
      hash: contentHash(text),
    });
  }

  const translations: Record<string, TranslationOutput> = {};
  const misses: ResolvedEntity[] = [];

  // 1. Check persistent SQLite cache first (0 API cost, unlimited rate!)
  for (const r of resolved) {
    const cached = queryOne<{ translated_text: string; source_lang: string; same_language: number }>(
      `SELECT translated_text, source_lang, same_language
         FROM content_translations
        WHERE entity_type = ? AND entity_id = ? AND target_lang = ? AND content_hash = ?`,
      r.entity_type,
      r.entity_id,
      targetLang,
      r.hash,
    );
    if (cached) {
      translations[r.key] = {
        text: String(cached.translated_text),
        source_lang: String(cached.source_lang || 'auto'),
        same_language: Boolean(cached.same_language),
        cached: true,
      };
    } else {
      misses.push(r);
    }
  }

  if (misses.length === 0) {
    return {
      target_lang: targetLang,
      configured: isTranslationConfigured(),
      model: translationModel(),
      translations,
      skipped,
    };
  }

  if (!isTranslationConfigured()) {
    // Return any cache hits already stored, plus configured=false so UI knows live API isn't configured yet.
    return {
      target_lang: targetLang,
      configured: false,
      model: translationModel(),
      translations,
      skipped: [...skipped, ...misses.map((m) => m.key)],
    };
  }

  // 2. Join any already in-flight promises for identical cache keys
  const waitingPromises: Array<{ key: string; promise: Promise<TranslationOutput> }> = [];
  const toFetch: ResolvedEntity[] = [];

  for (const m of misses) {
    const flightKey = `${m.entity_type}:${m.entity_id}:${targetLang}:${m.hash}`;
    const existing = inflight.get(flightKey);
    if (existing) {
      waitingPromises.push({ key: m.key, promise: existing });
    } else {
      toFetch.push(m);
    }
  }

  if (toFetch.length > 0) {
    const totalChars = toFetch.reduce((acc, e) => acc + e.text.length, 0);
    if (!checkAndRecordBudget(opts.clientIp, toFetch.length, totalChars)) {
      throw Object.assign(
        new Error('Translation rate limit reached. Please wait a few minutes and try again.'),
        { status: 429 },
      );
    }

    const resolvers = new Map<
      string,
      { resolve: (v: TranslationOutput) => void; reject: (e: unknown) => void; flightKey: string }
    >();
    for (const m of toFetch) {
      const flightKey = `${m.entity_type}:${m.entity_id}:${targetLang}:${m.hash}`;
      let resolveFn!: (v: TranslationOutput) => void;
      let rejectFn!: (e: unknown) => void;
      const p = new Promise<TranslationOutput>((res, rej) => {
        resolveFn = res;
        rejectFn = rej;
      });
      // Prevent unhandled rejection warning when initiator rethrows before awaiting waitingPromises
      p.catch(() => {});
      inflight.set(flightKey, p);
      resolvers.set(m.key, { resolve: resolveFn, reject: rejectFn, flightKey });
      waitingPromises.push({ key: m.key, promise: p });
    }

    try {
      const model = translationModel();
      const batchResults = await callGeminiBatch(toFetch, targetLang);
      const insertStmt = db.prepare(
        `INSERT OR REPLACE INTO content_translations
          (entity_type, entity_id, target_lang, content_hash, source_lang, same_language, translated_text, model, char_count)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );

      for (const m of toFetch) {
        const resItem = batchResults.get(m.key);
        const resolver = resolvers.get(m.key)!;
        if (resItem) {
          insertStmt.run(
            m.entity_type,
            m.entity_id,
            targetLang,
            m.hash,
            resItem.source_lang,
            resItem.same_language ? 1 : 0,
            resItem.translated_text,
            model,
            m.text.length,
          );
          resolver.resolve({
            text: resItem.translated_text,
            source_lang: resItem.source_lang,
            same_language: resItem.same_language,
            cached: false,
          });
        } else {
          // Graceful fallback if model omitted an item
          resolver.resolve({
            text: m.text,
            source_lang: 'auto',
            same_language: false,
            cached: false,
          });
        }
        inflight.delete(resolver.flightKey);
      }
    } catch (err) {
      for (const resolver of resolvers.values()) {
        inflight.delete(resolver.flightKey);
        resolver.reject(err);
      }
      throw err;
    }
  }

  for (const w of waitingPromises) {
    translations[w.key] = await w.promise;
  }

  return {
    target_lang: targetLang,
    configured: true,
    model: translationModel(),
    translations,
    skipped,
  };
}

export function getTranslationStats(): {
  enabled: boolean;
  model: string;
  cached_entries: number;
  cached_chars: number;
  languages_used: { target_lang: string; entries: number; chars: number }[];
} {
  const totals = queryOne<{ entries: number; chars: number }>(
    `SELECT COUNT(*) AS entries, COALESCE(SUM(char_count), 0) AS chars FROM content_translations`,
  );
  const byLang = queryAll<{ target_lang: string; entries: number; chars: number }>(
    `SELECT target_lang, COUNT(*) AS entries, COALESCE(SUM(char_count), 0) AS chars
       FROM content_translations
      GROUP BY target_lang
      ORDER BY entries DESC`,
  );
  return {
    enabled: isTranslationConfigured(),
    model: translationModel(),
    cached_entries: Number(totals?.entries || 0),
    cached_chars: Number(totals?.chars || 0),
    languages_used: byLang.map((r) => ({
      target_lang: String(r.target_lang),
      entries: Number(r.entries || 0),
      chars: Number(r.chars || 0),
    })),
  };
}
