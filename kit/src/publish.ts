// Uploads a pack to Homebrew Arcade as a private test build, through the arcade's "packs" function.
// Resumable: state lives in <game>/.homebrewt/state.json, R2 keeps finished parts, and the arcade only asks for files
// it doesn't already have, so an interrupted or repeated publish picks up where it stopped.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, open, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { accessToken, settings } from './auth.ts';
import { buildManifest, readConfig, saveManifest, startChunkAdvice, writeConfig } from './build.ts';
import { fmt } from './files.ts';

type State = { last_version: number; upload?: { pack_id: string; game_id: string; manifest_sha: string; version: number } };
type Missing = { sha256: string; bytes: number };
type Log = (line: string) => void;

const statePath = (dir: string) => join(dir, '.homebrewt', 'state.json');
async function readState(dir: string): Promise<State> {
  return existsSync(statePath(dir)) ? (JSON.parse(await readFile(statePath(dir), 'utf8')) as State) : { last_version: 0 };
}
async function writeState(dir: string, s: State) {
  await mkdir(join(dir, '.homebrewt'), { recursive: true });
  await writeFile(statePath(dir), JSON.stringify(s, null, 2) + '\n');
}

export class PacksError extends Error {
  details: Record<string, unknown>;
  constructor(message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.details = details;
  }
}

export async function packsApi(action: string, body: Record<string, unknown> = {}) {
  const { url, key } = await settings();
  const token = await accessToken();
  const res = await fetch(`${url}/functions/v1/packs`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify({ action, ...body }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) {
    const problems = Array.isArray(data.problems) ? `\n- ${data.problems.join('\n- ')}` : '';
    throw new PacksError(`${data.error ?? `The arcade answered ${res.status}.`}${problems}`, data);
  }
  return data;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function put(url: string, body: Uint8Array, headers: Record<string, string> = {}) {
  let last: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await sleep(1000 * 3 ** (attempt - 1));
    try {
      const res = await fetch(url, { method: 'PUT', body, headers });
      if (res.ok) return;
      last = new Error(`Upload refused (${res.status}): ${(await res.text()).slice(0, 200)}`);
      if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) break;
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await fn(item);
  }));
}

async function uploadFile(packId: string, file: Missing, abs: string, label: string, log: Log) {
  const u = await packsApi('upload', { pack_id: packId, sha256: file.sha256 });
  if (u.mode === 'done') return;
  if (u.mode === 'single') {
    log(`  ${label} (${fmt(file.bytes)})`);
    await put(u.url, await readFile(abs), u.headers ?? {});
  } else {
    const partSize = Number(u.part_size);
    const done = new Set<number>((u.done ?? []).map(Number));
    const todo = Array.from({ length: Number(u.parts) }, (_, i) => i + 1).filter((n) => !done.has(n));
    log(`  ${label} (${fmt(file.bytes)}, ${u.parts} parts${done.size ? `, ${done.size} already uploaded` : ''})`);
    const fh = await open(abs, 'r');
    try {
      let finished = done.size;
      for (let i = 0; i < todo.length; i += 100) {
        const batch = todo.slice(i, i + 100);
        const { urls } = await packsApi('part_urls', { pack_id: packId, sha256: file.sha256, parts: batch });
        await pool(batch, 3, async (n) => {
          const offset = (n - 1) * partSize;
          const length = Math.min(partSize, file.bytes - offset);
          const buf = Buffer.alloc(length);
          await fh.read(buf, 0, length, offset);
          await put(urls[n], buf);
          finished++;
          log(`    part ${finished}/${u.parts}`);
        });
      }
    } finally {
      await fh.close();
    }
  }
  await packsApi('complete', { pack_id: packId, sha256: file.sha256 });
}

export type PublishResult = { game_id: string; draft_id: string; test_link: string; findings: unknown[] };

export async function publish(gameDir: string, opts: { note?: string; log?: Log } = {}): Promise<PublishResult> {
  const log = opts.log ?? ((l: string) => console.log(l));
  const cfg = await readConfig(gameDir);
  const state = await readState(gameDir);
  const version = state.upload?.version ?? state.last_version + 1;
  log('Checking files…');
  const built = await buildManifest(gameDir, cfg, version);
  if (built.errors.length) {
    const advice = startChunkAdvice(built.manifest);
    throw new Error(`The pack has problems:\n- ${built.errors.join('\n- ')}${advice.length ? `\n\n${advice.join('\n')}` : ''}`);
  }
  await saveManifest(gameDir, built.manifest);
  const manifestSha = createHash('sha256').update(JSON.stringify(built.manifest)).digest('hex');

  let packId: string;
  let gameId: string;
  let missing: Missing[];
  if (state.upload && state.upload.manifest_sha === manifestSha) {
    const s = await packsApi('status', { pack_id: state.upload.pack_id });
    if (s.status !== 'uploading') {
      await writeState(gameDir, { last_version: state.upload.version });
      throw new Error('That upload was already finished. Run "hb publish" again to send a new build.');
    }
    ({ pack_id: packId, game_id: gameId } = state.upload);
    missing = s.missing ?? [];
    log(`Resuming upload: ${missing.length} file(s) left.`);
  } else {
    const b = await packsApi('begin', { game_id: cfg.game_id ?? null, manifest: built.manifest });
    packId = b.pack_id;
    gameId = b.game_id;
    missing = b.missing ?? [];
    await writeState(gameDir, { ...state, upload: { pack_id: packId, game_id: gameId, manifest_sha: manifestSha, version } });
    const totals = Object.entries(built.totals).map(([t, n]) => `${t} ${fmt(n!)}`).join(', ');
    log(`Build ${version} (${totals}). Uploading ${missing.length} new file(s), ${fmt(Number(b.bytes_to_upload ?? 0))}.`);
  }

  const pathOf = new Map<string, string>();
  for (const t of Object.values(built.manifest.tiers)) for (const c of t!.chunks) for (const f of c.files) pathOf.set(f.sha256, f.path);
  // Small files first so the start chunk is complete early; big engine data files last.
  for (const file of [...missing].sort((a, b) => a.bytes - b.bytes)) {
    const abs = built.blobs.get(file.sha256);
    if (!abs) throw new Error(`The arcade asked for a file that isn't in this build (${file.sha256.slice(0, 12)}…). Run "hb publish" again.`);
    await uploadFile(packId, file, abs, pathOf.get(file.sha256) ?? file.sha256, log);
  }

  log('Scanning and saving the test build…');
  const game = { title: cfg.title, description: cfg.description, category: cfg.category, orientation: cfg.orientation, visibility: cfg.visibility };
  let fin: Record<string, any>;
  try {
    fin = await packsApi('finalize', { pack_id: packId, note: opts.note, game });
  } catch (e) {
    const d = (e as PacksError).details;
    if (d?.reason === 'blocked') {
      const lines = ((d.findings as { file: string; text: string }[]) ?? []).map((f) => `- ${f.file}: ${f.text}`);
      throw new Error(`The rule scan blocked this build:\n${lines.join('\n')}`);
    }
    throw e;
  }
  if (!cfg.game_id) {
    cfg.game_id = fin.game_id;
    await writeConfig(gameDir, cfg);
  }
  await writeState(gameDir, { last_version: version });
  return { game_id: fin.game_id, draft_id: fin.draft_id, test_link: fin.test_link, findings: fin.findings ?? [] };
}
