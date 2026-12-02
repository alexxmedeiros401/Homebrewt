// Installed packs: the manifest format (schema v1) and its validator. Shared by the packs function, the connector
// and (copied) the app and Homebrewt. A single-file HTML game is the smallest valid pack: one tier per platform,
// one "start" chunk holding one file.
//
// {
//   "schema": 1,
//   "id": "<game id, or null for a new game>",
//   "version": 3,                         // creator's build number, increases with each upload
//   "title": "Iron Grudge",
//   "entry": "index.html",                // relative path; must be in every tier's start chunk
//   "platforms": ["pc", "mobile"],        // where it can run; "mobile" needs a mobile tier
//   "tiers": {
//     "mobile": { "total_bytes": 182000000, "chunks": [ { "id": "start", "files": [ { "path": "index.html", "bytes": 4210, "sha256": "…" } ] }, … ] },
//     "pc":     { "total_bytes": 612000000, "chunks": [ … ] }
//   }
// }
// The engine doesn't matter: plain JS, Godot, Unity WebGL and others all export a folder of web files.

export const PACK_SCHEMA = 1;
export const TIERS = ['mobile', 'pc'] as const;
export type Tier = (typeof TIERS)[number];
export type PackFile = { path: string; bytes: number; sha256: string };
export type PackChunk = { id: string; files: PackFile[] };
export type PackTier = { total_bytes: number; chunks: PackChunk[] };
export type PackManifest = {
  schema: number;
  id?: string | null;
  version: number;
  title: string;
  entry: string;
  platforms: Tier[];
  tiers: Partial<Record<Tier, PackTier>>;
};

/** The start chunk must be small enough to open the game quickly while the rest downloads. */
export const START_CHUNK_MAX = 64 * 1024 * 1024;
/** One file. Engine data files can be big; R2 multipart handles up to 5 TB, this keeps uploads sane. */
export const FILE_MAX = 4 * 1024 * 1024 * 1024;
/** Safety ceiling per tier (owner: Studio has no size limit; this only stops runaway uploads). */
export const TIER_MAX = 20 * 1024 * 1024 * 1024;
export const MAX_FILES = 20000;
export const MAX_CHUNKS = 500;

const PATH_RE = /^[A-Za-z0-9][A-Za-z0-9._\-/ ]{0,199}$/;
const CHUNK_RE = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const HASH_RE = /^[0-9a-f]{64}$/;

/** Files the rule scan reads as text (everything else is checked by type and size only). */
export const TEXT_EXT = new Set(['html', 'htm', 'js', 'mjs', 'css', 'json', 'txt', 'svg', 'xml', 'csv']);
/** Every file type a pack may contain. Anything else (exe, dll, so, apk, ipa, bat, sh, jar, dex…) is refused. */
export const ALLOWED_EXT = new Set([
  ...TEXT_EXT,
  'wasm', 'data', 'pck', 'mem', 'symbols', 'unityweb', 'br', 'gz', 'bin', 'dat', 'pak',
  'png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'ktx', 'ktx2', 'basis', 'dds',
  'mp3', 'ogg', 'wav', 'm4a', 'aac', 'opus', 'flac', 'mp4', 'webm',
  'ttf', 'otf', 'woff', 'woff2', 'glb', 'gltf', 'obj', 'mtl', 'fbx',
]);

export const ext = (path: string) => (path.split('/').pop()!.split('.').slice(1).pop() ?? '').toLowerCase();

export const MIME: Record<string, string> = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript',
  css: 'text/css', json: 'application/json', svg: 'image/svg+xml', wasm: 'application/wasm', png: 'image/png',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', mp3: 'audio/mpeg', ogg: 'audio/ogg',
  wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm', woff: 'font/woff', woff2: 'font/woff2',
  ttf: 'font/ttf', otf: 'font/otf', glb: 'model/gltf-binary', gltf: 'model/gltf+json', txt: 'text/plain', xml: 'application/xml',
};
export const mimeOf = (path: string) => MIME[ext(path)] ?? 'application/octet-stream';

/** Where a file's bytes live in R2. Content-addressed per game, so an update only uploads (and players only
 *  download) the files that changed. */
export const blobKey = (gameId: string, sha256: string) => `packs/${gameId}/blobs/${sha256}`;
/** The manifest sits in the creator's folder like every other game file (game_files, the files function). */
export const manifestKey = (userId: string, gameId: string, packId: string) => `${userId}/packs/${gameId}/${packId}.json`;

export type ManifestCheck = { ok: boolean; errors: string[]; totals: Partial<Record<Tier, number>>; files: Map<string, PackFile> };

/** Checks a manifest. `files` is every distinct file (by hash) across tiers, for the upload list. */
export function validateManifest(m: unknown): ManifestCheck {
  const errors: string[] = [];
  const totals: Partial<Record<Tier, number>> = {};
  const files = new Map<string, PackFile>();
  const err = (s: string) => errors.length < 50 && errors.push(s);
  const x = m as PackManifest;
  if (!x || typeof x !== 'object') return { ok: false, errors: ['The manifest isn’t a JSON object.'], totals, files };
  if (x.schema !== PACK_SCHEMA) err(`schema must be ${PACK_SCHEMA}.`);
  if (!Number.isInteger(x.version) || x.version < 1) err('version must be a whole number, 1 or more.');
  if (typeof x.title !== 'string' || x.title.trim().length < 1 || x.title.length > 60) err('title must be 1–60 characters.');
  if (typeof x.entry !== 'string' || !PATH_RE.test(x.entry) || x.entry.includes('..') || !['html', 'htm'].includes(ext(x.entry))) {
    err('entry must be the relative path of an .html file.');
  }
  const platforms = Array.isArray(x.platforms) ? x.platforms : [];
  if (!platforms.length || platforms.some((p) => !TIERS.includes(p))) err('platforms must list "pc" and/or "mobile".');
  if (!x.tiers || typeof x.tiers !== 'object') err('tiers is missing.');
  for (const p of platforms) if (!x.tiers?.[p]) err(`platforms says "${p}" but there is no ${p} tier.`);
  let fileCount = 0;
  for (const name of Object.keys(x.tiers ?? {})) {
    if (!TIERS.includes(name as Tier)) {
      err(`Unknown tier "${name}" (use "mobile" and/or "pc").`);
      continue;
    }
    const t = x.tiers[name as Tier]!;
    if (!Array.isArray(t.chunks) || !t.chunks.length) {
      err(`${name}: needs at least one chunk.`);
      continue;
    }
    if (t.chunks.length > MAX_CHUNKS) err(`${name}: more than ${MAX_CHUNKS} chunks.`);
    if (t.chunks[0].id !== 'start') err(`${name}: the first chunk must be "start".`);
    const seenChunk = new Set<string>();
    const seenPath = new Set<string>();
    let sum = 0;
    t.chunks.forEach((c, ci) => {
      if (!CHUNK_RE.test(String(c.id))) err(`${name}: chunk ${ci + 1} has a bad id (a-z, 0-9, _ and -).`);
      if (seenChunk.has(c.id)) err(`${name}: chunk "${c.id}" appears twice.`);
      seenChunk.add(c.id);
      if (!Array.isArray(c.files) || !c.files.length) err(`${name}/${c.id}: no files.`);
      let chunkBytes = 0;
      for (const f of c.files ?? []) {
        fileCount++;
        const where = `${name}/${c.id}/${f?.path}`;
        if (typeof f?.path !== 'string' || !PATH_RE.test(f.path) || f.path.includes('..') || f.path.startsWith('/')) {
          err(`${where}: bad path.`);
          continue;
        }
        if (!ALLOWED_EXT.has(ext(f.path))) err(`${where}: .${ext(f.path) || '(none)'} files aren’t allowed in packs.`);
        if (seenPath.has(f.path)) err(`${where}: the same path is listed twice in this tier.`);
        seenPath.add(f.path);
        if (!Number.isInteger(f.bytes) || f.bytes < 0 || f.bytes > FILE_MAX) err(`${where}: bad size.`);
        if (typeof f.sha256 !== 'string' || !HASH_RE.test(f.sha256)) err(`${where}: sha256 must be 64 lowercase hex characters.`);
        else {
          const prev = files.get(f.sha256);
          if (prev && prev.bytes !== f.bytes) err(`${where}: same hash as ${prev.path} but a different size.`);
          if (!prev) files.set(f.sha256, { path: f.path, bytes: f.bytes, sha256: f.sha256 });
        }
        chunkBytes += f.bytes || 0;
      }
      if (ci === 0 && chunkBytes > START_CHUNK_MAX) err(`${name}: the start chunk is over ${START_CHUNK_MAX / 1048576} MB; move levels into later chunks.`);
      sum += chunkBytes;
    });
    if (!t.chunks[0].files?.some((f) => f.path === x.entry)) err(`${name}: the entry file must be in the start chunk.`);
    if (t.total_bytes !== sum) err(`${name}: total_bytes is ${t.total_bytes} but the files add up to ${sum}.`);
    if (sum > TIER_MAX) err(`${name}: over the ${TIER_MAX / 1073741824} GB safety limit.`);
    totals[name as Tier] = sum;
  }
  if (fileCount > MAX_FILES) err(`More than ${MAX_FILES} files.`);
  return { ok: errors.length === 0, errors, totals, files };
}

/** A single-file HTML game as a pack (the same pipeline handles both). */
export function singleFileManifest(opts: { title: string; bytes: number; sha256: string; version?: number; platforms?: Tier[] }): PackManifest {
  const file = { path: 'index.html', bytes: opts.bytes, sha256: opts.sha256 };
  const tier = { total_bytes: opts.bytes, chunks: [{ id: 'start', files: [file] }] };
  const platforms = opts.platforms ?? ['pc', 'mobile'];
  return {
    schema: PACK_SCHEMA,
    version: opts.version ?? 1,
    title: opts.title,
    entry: 'index.html',
    platforms,
    tiers: Object.fromEntries(platforms.map((p) => [p, tier])),
  };
}

/** Files of a tier in download order, plus which chunk each belongs to. */
export function tierFiles(m: PackManifest, tier: Tier) {
  return (m.tiers[tier]?.chunks ?? []).flatMap((c) => c.files.map((f) => ({ ...f, chunk: c.id })));
}
