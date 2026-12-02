// Turns a game folder (plus its homebrewt.json) into a pack manifest the arcade accepts.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { hashFile, walk, globToRegExp, type Found } from './files.ts';
import { TIERS, validateManifest, START_CHUNK_MAX, type PackChunk, type PackManifest, type Tier } from './pack.ts';

export type ChunkRule = { id: string; include: string[] };
export type HbConfig = {
  title: string;
  description?: string;
  category?: string;
  orientation?: string;
  visibility?: string;
  game_id?: string | null;
  /** Godot projects: exact editor version ("4.7.2"). Default: newest patch of the version project.godot names. */
  godot?: string;
  entry?: string;
  platforms?: Tier[];
  /** Folder for each tier, relative to the game folder. Default: the game folder itself for every platform. */
  tiers?: Partial<Record<Tier, string>>;
  /** Ordered chunk rules. Files no rule matches: root files go to "start", each top-level folder becomes its own chunk. */
  chunks?: ChunkRule[];
};

export const CONFIG = 'homebrewt.json';

export async function readConfig(gameDir: string): Promise<HbConfig> {
  const p = join(gameDir, CONFIG);
  if (!existsSync(p)) throw new Error(`No ${CONFIG} in ${gameDir}. Run "hb init" there first.`);
  const cfg = JSON.parse(await readFile(p, 'utf8')) as HbConfig;
  if (!cfg.title) throw new Error(`${CONFIG} needs a "title".`);
  return cfg;
}

export async function writeConfig(gameDir: string, cfg: HbConfig) {
  await writeFile(join(gameDir, CONFIG), JSON.stringify(cfg, null, 2) + '\n');
}

/** Chunk ids allow a-z, 0-9, _ and -, up to 40 characters, starting with a letter or digit. */
export function chunkId(name: string) {
  const id = name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^[-_]+|[-]+$/g, '').slice(0, 40);
  return id || 'misc';
}

export function assignChunks(files: Found[], entry: string, rules: ChunkRule[] = []) {
  const compiled = rules.map((r) => ({ id: chunkId(r.id), res: r.include.map(globToRegExp) }));
  const order = ['start', ...compiled.map((r) => r.id).filter((id) => id !== 'start')];
  const auto: string[] = [];
  const byChunk = new Map<string, Found[]>();
  for (const f of files) {
    let id: string;
    if (f.path === entry) id = 'start';
    else {
      const rule = compiled.find((r) => r.res.some((re) => re.test(f.path)));
      if (rule) id = rule.id;
      else if (!f.path.includes('/')) id = 'start';
      else {
        id = chunkId(f.path.split('/')[0]);
        if (!order.includes(id) && !auto.includes(id)) auto.push(id);
      }
    }
    if (!byChunk.has(id)) byChunk.set(id, []);
    byChunk.get(id)!.push(f);
  }
  return [...order, ...auto.sort()].filter((id) => byChunk.get(id)?.length).map((id) => ({ id, files: byChunk.get(id)! }));
}

export type Built = {
  manifest: PackManifest;
  /** sha256 → absolute path on disk, for uploading. */
  blobs: Map<string, string>;
  totals: Partial<Record<Tier, number>>;
  errors: string[];
};

export async function buildManifest(gameDir: string, cfg: HbConfig, version: number): Promise<Built> {
  const root = resolve(gameDir);
  const entry = cfg.entry ?? 'index.html';
  const platforms = cfg.platforms ?? ['pc', 'mobile'];
  const tierDirs: Partial<Record<Tier, string>> = cfg.tiers ?? Object.fromEntries(platforms.map((p) => [p, '.']));
  const blobs = new Map<string, string>();
  const hashCache = new Map<string, string>();
  const tiers: PackManifest['tiers'] = {};
  for (const tier of TIERS) {
    const dir = tierDirs[tier];
    if (!dir) continue;
    const abs = resolve(root, dir);
    if (!existsSync(abs)) throw new Error(`The ${tier} folder "${dir}" doesn't exist.`);
    const files = await walk(abs);
    if (!files.some((f) => f.path === entry)) throw new Error(`The ${tier} folder has no ${entry}. Set "entry" in ${CONFIG}.`);
    const chunks: PackChunk[] = [];
    let total = 0;
    for (const c of assignChunks(files, entry, cfg.chunks)) {
      const out: PackChunk = { id: c.id, files: [] };
      for (const f of c.files) {
        let sha = hashCache.get(f.abs);
        if (!sha) {
          sha = await hashFile(f.abs);
          hashCache.set(f.abs, sha);
        }
        if (!blobs.has(sha)) blobs.set(sha, f.abs);
        out.files.push({ path: f.path, bytes: f.bytes, sha256: sha });
        total += f.bytes;
      }
      chunks.push(out);
    }
    tiers[tier] = { total_bytes: total, chunks };
  }
  const manifest: PackManifest = {
    schema: 1,
    id: cfg.game_id ?? null,
    version,
    title: cfg.title,
    entry,
    platforms,
    tiers,
  };
  const check = validateManifest(manifest);
  return { manifest, blobs, totals: check.totals, errors: check.errors };
}

/** Plain-language advice when the start chunk is too big to open quickly. */
export function startChunkAdvice(m: PackManifest): string[] {
  const out: string[] = [];
  for (const [tier, t] of Object.entries(m.tiers)) {
    const start = t!.chunks[0];
    const bytes = start.files.reduce((s, f) => s + f.bytes, 0);
    if (bytes <= START_CHUNK_MAX) continue;
    const big = [...start.files].sort((a, b) => b.bytes - a.bytes).slice(0, 5).map((f) => f.path);
    out.push(
      `${tier}: the start chunk is too big to open quickly. Move level files into folders (each folder becomes its own chunk) ` +
        `or add chunk rules in ${CONFIG}. Biggest start files: ${big.join(', ')}`,
    );
  }
  return out;
}

export async function saveManifest(gameDir: string, m: PackManifest) {
  const dir = join(gameDir, '.homebrewt');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(m, null, 2) + '\n');
}
