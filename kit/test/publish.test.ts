// End-to-end publish against a stand-in for the arcade's packs function and R2.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SINGLE_MAX = 1000;
const PART = 400;

type Blob = { bytes: number; status: 'pending' | 'done'; parts: Map<number, Buffer>; data?: Buffer };

function mockArcade() {
  const blobs = new Map<string, Blob>();
  const packs = new Map<string, { status: string; manifest: any }>();
  const calls: string[] = [];
  let failPart: number | null = null;
  let base = '';
  const body = (req: any) => new Promise<Buffer>((ok) => {
    const parts: Buffer[] = [];
    req.on('data', (d: Buffer) => parts.push(d)).on('end', () => ok(Buffer.concat(parts)));
  });
  const server: Server = createServer(async (req, res) => {
    const send = (code: number, data: unknown) => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    const url = new URL(req.url!, base);
    if (req.method === 'PUT') {
      const buf = await body(req);
      const [, , sha, , n] = url.pathname.split('/');
      const b = blobs.get(sha)!;
      if (n) {
        if (failPart === Number(n)) {
          failPart = null;
          return send(400, { error: 'simulated drop' });
        }
        b.parts.set(Number(n), buf);
      } else {
        if (createHash('sha256').update(buf).digest('hex') !== sha) return send(400, { error: 'hash mismatch' });
        b.data = buf;
      }
      return send(200, {});
    }
    if (req.headers.authorization !== 'Bearer test-token') return send(401, { error: 'Sign in first.' });
    const a = JSON.parse((await body(req)).toString());
    calls.push(a.action);
    if (a.action === 'begin') {
      const id = `pack-${packs.size + 1}`;
      packs.set(id, { status: 'uploading', manifest: a.manifest });
      const missing: { sha256: string; bytes: number }[] = [];
      for (const t of Object.values<any>(a.manifest.tiers)) for (const c of t.chunks) for (const f of c.files) {
        if (!blobs.has(f.sha256)) blobs.set(f.sha256, { bytes: f.bytes, status: 'pending', parts: new Map() });
        if (blobs.get(f.sha256)!.status === 'pending' && !missing.some((m) => m.sha256 === f.sha256)) missing.push({ sha256: f.sha256, bytes: f.bytes });
      }
      return send(200, { pack_id: id, game_id: a.game_id ?? 'game-1', missing, bytes_to_upload: missing.reduce((s, m) => s + m.bytes, 0) });
    }
    const pack = packs.get(a.pack_id)!;
    if (a.action === 'status') {
      const missing = [...blobs].filter(([, b]) => b.status === 'pending').map(([sha256, b]) => ({ sha256, bytes: b.bytes }));
      return send(200, { status: pack.status, missing });
    }
    const b = blobs.get(a.sha256);
    if (a.action === 'upload') {
      if (b!.status === 'done') return send(200, { mode: 'done' });
      if (b!.bytes <= SINGLE_MAX) return send(200, { mode: 'single', url: `${base}/r2/${a.sha256}`, headers: { 'x-amz-checksum-sha256': 'x' } });
      return send(200, { mode: 'multipart', upload_id: 'u1', part_size: PART, parts: Math.ceil(b!.bytes / PART), done: [...b!.parts.keys()] });
    }
    if (a.action === 'part_urls') {
      return send(200, { urls: Object.fromEntries(a.parts.map((n: number) => [n, `${base}/r2/${a.sha256}/part/${n}`])) });
    }
    if (a.action === 'complete') {
      const data = b!.data ?? Buffer.concat([...b!.parts.entries()].sort((x, y) => x[0] - y[0]).map(([, p]) => p));
      if (data.length !== b!.bytes || createHash('sha256').update(data).digest('hex') !== a.sha256) return send(400, { error: 'Size doesn’t match.' });
      b!.status = 'done';
      return send(200, { ok: true });
    }
    if (a.action === 'finalize') {
      if ([...blobs.values()].some((x) => x.status === 'pending')) return send(400, { error: 'Some files haven’t finished uploading yet.' });
      pack.status = 'draft';
      return send(200, { ok: true, game_id: 'game-1', draft_id: 'draft-1', test_link: 'https://thehomebrewarcade.com/test/draft-1', findings: [] });
    }
    send(400, { error: 'unknown action' });
  });
  return {
    blobs,
    calls,
    failNextPart: (n: number) => (failPart = n),
    start: () => new Promise<string>((ok) => server.listen(0, '127.0.0.1', () => {
      base = `http://127.0.0.1:${(server.address() as any).port}`;
      ok(base);
    })),
    stop: () => server.close(),
  };
}

test('publish uploads, survives a dropped part, resumes, and only sends changes next time', async () => {
  const arcade = mockArcade();
  const base = await arcade.start();
  const home = await mkdtemp(join(tmpdir(), 'hb-home-'));
  await writeFile(join(home, 'session.json'), JSON.stringify({ access_token: 'test-token', refresh_token: 'r', expires_at: 9e9, email: 'a@b.c' }));
  process.env.HOMEBREWT_HOME = home;
  process.env.HOMEBREWT_SUPABASE_URL = base;
  process.env.HOMEBREWT_SUPABASE_KEY = 'pk';
  const { publish } = await import('../src/publish.ts');

  const dir = await mkdtemp(join(tmpdir(), 'hb-game-'));
  await mkdir(join(dir, 'forest'));
  await writeFile(join(dir, 'index.html'), '<html><head></head></html>');
  await writeFile(join(dir, 'forest', 'level.pck'), Buffer.from(Array.from({ length: 1500 }, (_, i) => i % 251)));
  await writeFile(join(dir, 'homebrewt.json'), JSON.stringify({ title: 'Iron Grudge', description: 'A test game for the publish flow.', platforms: ['pc'] }));
  const log: string[] = [];

  arcade.failNextPart(2);
  await assert.rejects(publish(dir, { log: (l) => log.push(l) }), /simulated drop/);

  const r = await publish(dir, { note: 'first', log: (l) => log.push(l) });
  assert.equal(r.test_link, 'https://thehomebrewarcade.com/test/draft-1');
  assert.ok(log.some((l) => l.startsWith('Resuming upload')), 'second run resumes the same pack');
  assert.ok(log.some((l) => l.includes('already uploaded')), 'finished parts are skipped');
  const cfg = JSON.parse(await readFile(join(dir, 'homebrewt.json'), 'utf8'));
  assert.equal(cfg.game_id, 'game-1', 'new game id is saved');

  // A one-file change uploads one file.
  await writeFile(join(dir, 'index.html'), '<html><head></head><body>v2</body></html>');
  log.length = 0;
  await publish(dir, { log: (l) => log.push(l) });
  assert.ok(log.some((l) => l.includes('Build 2') && l.includes('1 new file')), log.join('\n'));
  arcade.stop();
});
