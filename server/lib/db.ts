import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import initSqlJs, { type Database as SqlJsDatabase, type SqlJsStatic } from 'sql.js';
import { getStore } from '@netlify/blobs';
import { MARKETPLACE_RELEASED } from '../../shared/marketplace.ts';

export const IS_NETLIFY = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
export const DATA_DIR = IS_NETLIFY ? '/tmp/homebrewt-data' : path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const DB_PATH = path.join(DATA_DIR, 'homebrewt.db');

if (!IS_NETLIFY) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(path.join(UPLOADS_DIR, 'seed'), { recursive: true });
}

interface PreparedLike {
  run: (...params: unknown[]) => { lastInsertRowid: number; changes: number };
  get: (...params: unknown[]) => Record<string, unknown> | undefined;
  all: (...params: unknown[]) => Record<string, unknown>[];
}

interface DbLike {
  exec: (sql: string) => void;
  prepare: (sql: string) => PreparedLike;
}

let nativeDb: any = null;
let sqlJsModule: SqlJsStatic | null = null;
let sqlJsDb: SqlJsDatabase | null = null;
let dbDirty = false;
let lastBlobEtag: string | null = null;

function normalizeParams(params: unknown[]): (string | number | Uint8Array | null)[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    if (typeof p === 'number' || typeof p === 'string' || p instanceof Uint8Array) return p;
    return String(p);
  });
}

function getSqlJsEngine(): DbLike {
  if (!sqlJsDb) {
    throw new Error('SQLite database not initialized yet. Call initDb() first.');
  }
  const raw = sqlJsDb;
  return {
    exec(sql: string) {
      raw.exec(sql);
      if (/\b(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|REPLACE)\b/i.test(sql)) {
        dbDirty = true;
      }
    },
    prepare(sql: string): PreparedLike {
      return {
        run(...params: unknown[]) {
          const stmt = raw.prepare(sql);
          try {
            stmt.bind(normalizeParams(params));
            stmt.step();
          } finally {
            stmt.free();
          }
          dbDirty = true;
          const idRes = raw.exec('SELECT last_insert_rowid()');
          const lastInsertRowid = Number(idRes[0]?.values?.[0]?.[0] ?? 0);
          const changes = raw.getRowsModified();
          return { lastInsertRowid, changes };
        },
        get(...params: unknown[]) {
          const stmt = raw.prepare(sql);
          try {
            stmt.bind(normalizeParams(params));
            if (!stmt.step()) return undefined;
            return { ...stmt.getAsObject() };
          } finally {
            stmt.free();
          }
        },
        all(...params: unknown[]) {
          const stmt = raw.prepare(sql);
          const rows: Record<string, unknown>[] = [];
          try {
            stmt.bind(normalizeParams(params));
            while (stmt.step()) {
              rows.push({ ...stmt.getAsObject() });
            }
          } finally {
            stmt.free();
          }
          return rows;
        },
      };
    },
  };
}

export const db: DbLike = {
  exec(sql: string) {
    if (nativeDb) {
      nativeDb.exec(sql);
      return;
    }
    getSqlJsEngine().exec(sql);
  },
  prepare(sql: string): PreparedLike {
    if (nativeDb) {
      const stmt = nativeDb.prepare(sql);
      return {
        run: (...params: unknown[]) => stmt.run(...(params as any[])),
        get: (...params: unknown[]) => stmt.get(...(params as any[])),
        all: (...params: unknown[]) => stmt.all(...(params as any[])),
      };
    }
    return getSqlJsEngine().prepare(sql);
  },
};

function resolveSqlJsWasm(): ArrayBuffer | undefined {
  const candidates = [
    path.join(process.cwd(), 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
    path.join('/var/task', 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm'),
  ];
  try {
    const req = createRequire(import.meta.url);
    candidates.unshift(req.resolve('sql.js/dist/sql-wasm.wasm'));
  } catch {
    // ignore
  }
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const buf = fs.readFileSync(p);
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
    }
  }
  return undefined;
}

export async function initLocalDb(): Promise<void> {
  if (nativeDb) return;
  const modName = 'node:' + 'sqlite';
  const { DatabaseSync } = await import(modName);
  nativeDb = new DatabaseSync(DB_PATH);
  nativeDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);
}

const DB_STORE_NAME = 'homebrewt-db';
const DB_BLOB_KEY = 'homebrewt-v1.sqlite';

const analyticsSchema = `
  CREATE TABLE IF NOT EXISTS member_acquisition (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    method TEXT NOT NULL,
    visitor TEXT,
    first_touch TEXT,
    last_touch TEXT,
    returned7 INTEGER NOT NULL DEFAULT 0,
    returned30 INTEGER NOT NULL DEFAULT 0
  );
`;

const identitySchema = `
  CREATE TABLE IF NOT EXISTS user_identities (
    provider TEXT NOT NULL CHECK (provider IN ('google', 'apple')),
    subject TEXT NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    PRIMARY KEY (provider, subject),
    UNIQUE (provider, user_id)
  );
`;

const protectionSchema = `
  CREATE TABLE IF NOT EXISTS forum_limits (
    scope TEXT PRIMARY KEY, expires INTEGER NOT NULL, hits INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS limits_expiry ON forum_limits(expires);
  CREATE TABLE IF NOT EXISTS email_codes (
    email TEXT PRIMARY KEY, digest TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS held_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    thread_id INTEGER, payload TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS media_uploads (
    name TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    type TEXT NOT NULL, size INTEGER NOT NULL, upload_id TEXT, ready INTEGER DEFAULT 0,
    created INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS media_allowance ON media_uploads(user_id,created);
`;

const translationSchema = `
  CREATE TABLE IF NOT EXISTS content_translations (
    entity_type TEXT NOT NULL CHECK (entity_type IN ('thread_title', 'post', 'thread_preview', 'poll_question', 'poll_option', 'catalog')),
    entity_id TEXT NOT NULL,
    target_lang TEXT NOT NULL,
    content_hash TEXT NOT NULL,
    source_lang TEXT NOT NULL DEFAULT 'auto',
    same_language INTEGER NOT NULL DEFAULT 0,
    translated_text TEXT NOT NULL,
    model TEXT NOT NULL DEFAULT 'gemini-3.1-flash-lite',
    char_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (entity_type, entity_id, target_lang, content_hash)
  );
  CREATE INDEX IF NOT EXISTS idx_translations_lookup ON content_translations(entity_type, entity_id, target_lang);
`;

export async function loadNetlifyDb(): Promise<void> {
  if (!sqlJsModule) {
    const wasmBinary = resolveSqlJsWasm();
    sqlJsModule = await initSqlJs(wasmBinary ? { wasmBinary } : undefined);
  }

  // Production must never replace a missing or unreadable forum with a demo database.
  const store = getStore({ name: DB_STORE_NAME, consistency: 'strong' });
  const entry = await store.getWithMetadata(DB_BLOB_KEY, { type: 'arrayBuffer' });
  if (!entry?.data || !entry.etag) throw new Error('Forum snapshot unavailable');
  if (sqlJsDb && !dbDirty && entry.etag === lastBlobEtag) return;

  const snapshot = new sqlJsModule.Database(new Uint8Array(entry.data));
  snapshot.exec('PRAGMA foreign_keys = ON;');
  snapshot.exec(identitySchema);
  snapshot.exec(analyticsSchema);
  snapshot.exec(translationSchema);
  snapshot.exec(protectionSchema);
  sqlJsDb?.close();
  sqlJsDb = snapshot;
  lastBlobEtag = entry.etag;
  dbDirty = false;
}

export async function saveNetlifyDbIfDirty(): Promise<void> {
  if (!sqlJsDb || !dbDirty || !lastBlobEtag) return;
  const bytes = sqlJsDb.export();
  // sql.js reopens the database during export, resetting connection pragmas.
  sqlJsDb.exec('PRAGMA foreign_keys = ON;');
  const store = getStore({ name: DB_STORE_NAME, consistency: 'strong' });
  const result = await store.set(DB_BLOB_KEY, bytes.slice().buffer, { onlyIfMatch: lastBlobEtag });
  if (!result.modified) throw new Error('Forum changed during save');
  lastBlobEtag = result.etag ?? null;
  dbDirty = false;
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      custom_title TEXT,
      avatar_url TEXT,
      banner_url TEXT,
      bio TEXT,
      signature TEXT,
      location TEXT,
      website TEXT,
      github_url TEXT,
      itch_url TEXT,
      steam_url TEXT,
      engine_tags TEXT NOT NULL DEFAULT '[]',
      ai_stack_tags TEXT NOT NULL DEFAULT '[]',
      post_count INTEGER NOT NULL DEFAULT 0,
      thread_count INTEGER NOT NULL DEFAULT 0,
      reaction_score INTEGER NOT NULL DEFAULT 0,
      reputation_score INTEGER NOT NULL DEFAULT 0,
      trophy_points INTEGER NOT NULL DEFAULT 0,
      solutions_count INTEGER NOT NULL DEFAULT 0,
      media_count INTEGER NOT NULL DEFAULT 0,
      warnings_count INTEGER NOT NULL DEFAULT 0,
      is_banned INTEGER NOT NULL DEFAULT 0,
      ban_reason TEXT,
      is_verified_dev INTEGER NOT NULL DEFAULT 0,
      show_signatures INTEGER NOT NULL DEFAULT 1,
      density_mode TEXT NOT NULL DEFAULT 'comfortable',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_active_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    ${identitySchema}
    ${analyticsSchema}

    ${translationSchema}
    ${protectionSchema}

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_marketplace INTEGER NOT NULL DEFAULT 0,
      min_role_read TEXT NOT NULL DEFAULT 'guest'
    );

    CREATE TABLE IF NOT EXISTS forums (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
      parent_forum_id INTEGER REFERENCES forums(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT 'MessageSquare',
      sort_order INTEGER NOT NULL DEFAULT 0,
      min_role_read TEXT NOT NULL DEFAULT 'guest',
      min_role_post TEXT NOT NULL DEFAULT 'member',
      is_locked INTEGER NOT NULL DEFAULT 0,
      is_marketplace INTEGER NOT NULL DEFAULT 0,
      thread_count INTEGER NOT NULL DEFAULT 0,
      post_count INTEGER NOT NULL DEFAULT 0,
      last_post_id INTEGER
    );

    CREATE TABLE IF NOT EXISTS prefixes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL DEFAULT '#17171a',
      bg_color TEXT NOT NULL DEFAULT '#c2f538',
      category_scope TEXT
    );

    CREATE TABLE IF NOT EXISTS threads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      forum_id INTEGER NOT NULL REFERENCES forums(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      prefix_id INTEGER REFERENCES prefixes(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      thread_type TEXT NOT NULL DEFAULT 'discussion',
      is_pinned INTEGER NOT NULL DEFAULT 0,
      is_locked INTEGER NOT NULL DEFAULT 0,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_solved INTEGER NOT NULL DEFAULT 0,
      solved_post_id INTEGER,
      view_count INTEGER NOT NULL DEFAULT 0,
      reply_count INTEGER NOT NULL DEFAULT 0,
      media_count INTEGER NOT NULL DEFAULT 0,
      reaction_count INTEGER NOT NULL DEFAULT 0,
      tags TEXT NOT NULL DEFAULT '[]',
      ai_stack TEXT NOT NULL DEFAULT '[]',
      engine TEXT,
      progress_pct INTEGER,
      build_url TEXT,
      repo_url TEXT,
      bounty_points INTEGER NOT NULL DEFAULT 0,
      last_post_id INTEGER,
      last_post_at TEXT NOT NULL DEFAULT (datetime('now')),
      bumped_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_number INTEGER NOT NULL,
      content TEXT NOT NULL,
      is_op_update INTEGER NOT NULL DEFAULT 0,
      is_solution INTEGER NOT NULL DEFAULT 0,
      edit_count INTEGER NOT NULL DEFAULT 0,
      edited_at TEXT,
      edited_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      edit_reason TEXT,
      reaction_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS post_edits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      editor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      previous_content TEXT NOT NULL,
      reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS media_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      media_type TEXT NOT NULL DEFAULT 'image',
      url TEXT NOT NULL,
      secondary_url TEXT,
      thumbnail_url TEXT,
      caption TEXT,
      title TEXT,
      width INTEGER,
      height INTEGER,
      duration_sec INTEGER,
      mime_type TEXT,
      file_size INTEGER,
      sort_order INTEGER NOT NULL DEFAULT 0,
      views_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prompt_blueprints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
      thread_id INTEGER REFERENCES threads(id) ON DELETE SET NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      tool_name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      model_version TEXT,
      prompt_text TEXT NOT NULL,
      negative_prompt TEXT,
      parameters_json TEXT NOT NULL DEFAULT '{}',
      output_notes TEXT,
      copies_count INTEGER NOT NULL DEFAULT 0,
      forks_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reaction_type TEXT NOT NULL DEFAULT 'like',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(post_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS reputation_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
      amount INTEGER NOT NULL,
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS polls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_id INTEGER NOT NULL UNIQUE REFERENCES threads(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      allow_multiple INTEGER NOT NULL DEFAULT 0,
      is_closed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS poll_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      poll_id INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS poll_votes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      poll_id INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
      option_id INTEGER NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(poll_id, option_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS bookmarks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      label TEXT NOT NULL DEFAULT 'Saved',
      note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, post_id)
    );

    CREATE TABLE IF NOT EXISTS watched_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id INTEGER NOT NULL,
      notify_replies INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, target_type, target_id)
    );

    CREATE TABLE IF NOT EXISTS follows (
      follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      following_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (follower_id, following_id)
    );

    CREATE TABLE IF NOT EXISTS ignored_users (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      ignored_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, ignored_user_id)
    );

    CREATE TABLE IF NOT EXISTS trophies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      points INTEGER NOT NULL DEFAULT 10,
      icon TEXT NOT NULL DEFAULT 'Trophy',
      criteria_type TEXT NOT NULL,
      criteria_value INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS user_trophies (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      trophy_id INTEGER NOT NULL REFERENCES trophies(id) ON DELETE CASCADE,
      awarded_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (user_id, trophy_id)
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      creator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      last_message_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversation_participants (
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      last_read_at TEXT,
      is_archived INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (conversation_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS conversation_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      link TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS profile_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      profile_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS playtest_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_id INTEGER NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      platform TEXT NOT NULL,
      fps_avg INTEGER,
      controls_score INTEGER NOT NULL DEFAULT 5,
      ai_behavior_score INTEGER NOT NULL DEFAULT 5,
      visuals_score INTEGER NOT NULL DEFAULT 5,
      fun_score INTEGER NOT NULL DEFAULT 5,
      summary TEXT NOT NULL,
      bugs_found TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS tool_radar (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      website TEXT NOT NULL,
      pricing_model TEXT NOT NULL,
      description TEXT NOT NULL,
      best_for TEXT NOT NULL,
      rating_avg REAL NOT NULL DEFAULT 0,
      votes_count INTEGER NOT NULL DEFAULT 0,
      featured_thread_id INTEGER REFERENCES threads(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS tool_radar_votes (
      tool_id INTEGER NOT NULL REFERENCES tool_radar(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      score INTEGER NOT NULL,
      pros TEXT,
      cons TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (tool_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL,
      target_id INTEGER NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      moderator_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      resolution_note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS warnings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      moderator_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id INTEGER REFERENCES posts(id) ON DELETE SET NULL,
      points INTEGER NOT NULL DEFAULT 1,
      reason TEXT NOT NULL,
      expires_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS site_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS marketplace_listings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      forum_id INTEGER NOT NULL REFERENCES forums(id) ON DELETE CASCADE,
      seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      summary TEXT NOT NULL,
      description TEXT NOT NULL,
      price_usd REAL NOT NULL DEFAULT 0,
      pricing_model TEXT NOT NULL DEFAULT 'one_time',
      delivery_time TEXT NOT NULL DEFAULT 'Instant Download',
      review_copies_total INTEGER NOT NULL DEFAULT 0,
      review_copies_left INTEGER NOT NULL DEFAULT 0,
      demo_url TEXT,
      tags_json TEXT NOT NULL DEFAULT '[]',
      media_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'pending_review',
      mod_review_notes TEXT,
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      rating_avg REAL NOT NULL DEFAULT 5.0,
      sales_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS marketplace_waitlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      email TEXT NOT NULL,
      seller_type TEXT NOT NULL,
      portfolio_url TEXT,
      planned_offering TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS marketplace_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      listing_id INTEGER NOT NULL REFERENCES marketplace_listings(id) ON DELETE CASCADE,
      buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      verified_purchase INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS marketplace_inquiries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      listing_id INTEGER NOT NULL REFERENCES marketplace_listings(id) ON DELETE CASCADE,
      buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_threads_forum ON threads(forum_id, is_pinned DESC, bumped_at DESC);
    CREATE INDEX IF NOT EXISTS idx_posts_thread ON posts(thread_id, post_number ASC);
    CREATE INDEX IF NOT EXISTS idx_media_thread ON media_items(thread_id, sort_order ASC);
    CREATE INDEX IF NOT EXISTS idx_media_post ON media_items(post_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_reactions_post ON reactions(post_id);
    CREATE INDEX IF NOT EXISTS idx_recent_replies ON posts(created_at, thread_id, user_id) WHERE post_number > 1;
    CREATE INDEX IF NOT EXISTS idx_recent_reactions ON reactions(created_at, post_id, user_id);
  `);
}

export function getSetting(key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM site_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? String(row.value) : fallback;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    'INSERT INTO site_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
  ).run(key, value);
}

export function isMarketplaceLive(): boolean {
  return MARKETPLACE_RELEASED && getSetting('marketplace_live', 'false') === 'true';
}

export function slugify(input: string, maxLen = 72): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) return 'thread';
  if (cleaned.length <= maxLen) return cleaned;
  // Preserve exact word boundaries so slugs never slice mid-word (e.g., "zero-mix-")
  const nextChar = cleaned[maxLen];
  const cut = cleaned.slice(0, maxLen);
  if (nextChar === '-') return cut.replace(/-+$/g, '') || 'thread';
  const lastHyphen = cut.lastIndexOf('-');
  return (lastHyphen >= 24 ? cut.slice(0, lastHyphen) : cut).replace(/-+$/g, '') || 'thread';
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function queryAll<T = Record<string, unknown>>(sql: string, ...params: unknown[]): T[] {
  const rows = db.prepare(sql).all(...params);
  return rows.map((r) => ({ ...(r as Record<string, unknown>) }) as T);
}

export function queryOne<T = Record<string, unknown>>(sql: string, ...params: unknown[]): T | null {
  const row = db.prepare(sql).get(...params);
  return row ? ({ ...(row as Record<string, unknown>) } as T) : null;
}
