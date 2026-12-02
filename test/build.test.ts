import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assignChunks, buildManifest, chunkId } from '../src/build.ts';
import { globToRegExp, walk } from '../src/files.ts';
import { validateManifest } from '../src/pack.ts';
import { injectStub } from '../src/serve.ts';
import { sizeReport } from '../src/size.ts';

async function game(files: Record<string, string | number>) {
  const dir = await mkdtemp(join(tmpdir(), 'hb-'));
  for (const [path, content] of Object.entries(files)) {
    await mkdir(join(dir, path, '..'), { recursive: true });
    await writeFile(join(dir, path), typeof content === 'number' ? Buffer.alloc(content, 7) : content);
  }
  return dir;
}

test('globs', () => {
  assert.ok(globToRegExp('levels/forest/**').test('levels/forest/a/b.png'));
  assert.ok(globToRegExp('**/*.ogg').test('music/a.ogg'));
  assert.ok(globToRegExp('**/*.ogg').test('a.ogg'));
  assert.ok(!globToRegExp('*.js').test('lib/a.js'));
  assert.ok(globToRegExp('img/?.png').test('img/a.png'));
});

test('chunk ids are made safe', () => {
  assert.equal(chunkId('Level 1 (Forest)'), 'level-1-forest');
  assert.equal(chunkId('___'), 'misc');
});

test('root files go in start, each top-level folder is a chunk, rules win', () => {
  const f = (path: string) => ({ path, abs: path, bytes: 1 });
  const chunks = assignChunks(
    [f('index.html'), f('game.js'), f('Forest/a.png'), f('castle/b.png'), f('levels/ice/c.png'), f('ui/btn.png')],
    'index.html',
    [{ id: 'start', include: ['ui/**'] }, { id: 'ice', include: ['levels/ice/**'] }],
  );
  assert.deepEqual(chunks.map((c) => c.id), ['start', 'ice', 'castle', 'forest']);
  assert.deepEqual(chunks[0].files.map((x) => x.path), ['index.html', 'game.js', 'ui/btn.png']);
});

test('a folder game builds a valid manifest; identical files across tiers are stored once', async () => {
  const dir = await game({
    'homebrewt.json': '{}',
    '.git/HEAD': 'x',
    'pc/index.html': '<html></html>',
    'pc/forest/map.png': 3000,
    'mobile/index.html': '<html></html>',
    'mobile/forest/map.png': 1000,
  });
  const built = await buildManifest(dir, { title: 'Test', tiers: { pc: 'pc', mobile: 'mobile' }, platforms: ['pc', 'mobile'] }, 2);
  assert.deepEqual(built.errors, []);
  assert.equal(validateManifest(built.manifest).ok, true);
  assert.equal(built.manifest.tiers.pc!.total_bytes, 3000 + 13);
  assert.equal(built.blobs.size, 3, 'index.html is shared by both tiers');
  assert.equal(built.manifest.version, 2);
});

test('missing entry is a clear error', async () => {
  const dir = await game({ 'play.html': 'x' });
  await assert.rejects(buildManifest(dir, { title: 'T' }, 1), /no index\.html/);
});

test('walk skips dotfiles and tool files', async () => {
  const dir = await game({ 'index.html': 'x', '.homebrewt/state.json': '{}', 'node_modules/a.js': 'x', 't3.json': '{}', 'CLAUDE.md': 'x', 'index.png.import': 'x' });
  assert.deepEqual((await walk(dir)).map((f) => f.path), ['index.html']);
});

test('size report picks the lane', () => {
  const f = (path: string, bytes: number) => ({ path, abs: path, bytes });
  assert.match(sizeReport([f('index.html', 1000)]).lines[1], /HTML game/);
  assert.match(sizeReport([f('index.html', 1000), f('a.png', 1000)]).lines[1], /several files/);
  const big = sizeReport([f('index.html', 1000), f('music/a.wav', 200 * 1024 * 1024)]);
  assert.match(big.lines[1], /installed pack/);
  assert.ok(big.lines.some((l) => l.includes('uncompressed audio')));
});

test('the stand-in bridge goes first in <head>', () => {
  assert.match(injectStub('<html><head lang="x"><script>game()</script>'), /<head lang="x">\n<script src="\/__homebrewt\/stub\.js"><\/script><script>game/);
  assert.match(injectStub('<canvas></canvas>'), /^<script src/);
});
