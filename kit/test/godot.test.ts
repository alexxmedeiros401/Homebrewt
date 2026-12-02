import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';
import { editorAsset, ensurePresets, pickNewest, projectInfo } from '../src/godot.ts';
import { extract, fileSource, httpSource, listEntries } from '../src/zip.ts';

/** A minimal zip writer for fixtures: deflated and stored entries, Unix modes. */
function makeZip(files: { name: string; data: Buffer; store?: boolean; mode?: number }[]) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const body = f.store ? f.data : deflateRawSync(f.data);
    const name = Buffer.from(f.name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(f.store ? 0 : 8, 8);
    local.writeUInt32LE(crc32(f.data), 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x031e, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(f.store ? 0 : 8, 10);
    central.writeUInt32LE(crc32(f.data), 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(f.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(((0o100000 | (f.mode ?? 0o644)) << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, body);
    centrals.push(central, name);
    offset += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const fixture = () =>
  makeZip([
    { name: 'templates/version.txt', data: Buffer.from('4.7.2.stable') },
    { name: 'templates/web_nothreads_release.zip', data: Buffer.alloc(50000, 3) },
    { name: 'templates/windows_release_x86_64.exe', data: Buffer.alloc(400000, 9), store: true },
    { name: 'Godot', data: Buffer.from('#!/bin/sh\n'), mode: 0o755 },
  ]);

test('zip: list and extract from a file, keeping execute bits and filtering', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hb-zip-'));
  await writeFile(join(dir, 'a.zip'), fixture());
  const src = await fileSource(join(dir, 'a.zip'));
  assert.equal((await listEntries(src)).length, 4);
  const out = await extract(src, join(dir, 'out'), (n) => (n.startsWith('templates/web') || n === 'Godot' ? n.replace('templates/', '') : null));
  await src.close!();
  assert.deepEqual(out.map((p) => p.split('/').pop()).sort(), ['Godot', 'web_nothreads_release.zip']);
  assert.equal((await readFile(join(dir, 'out', 'web_nothreads_release.zip'))).length, 50000);
});

test('zip: reads only the wanted entries over HTTP ranges', async () => {
  const zip = fixture();
  let bytesServed = 0;
  const server = createServer((req, res) => {
    const m = /bytes=(\d+)-(\d+)/.exec(req.headers.range ?? '');
    if (!m) {
      res.writeHead(200, { 'content-length': zip.length });
      return res.end(zip);
    }
    const [a, b] = [Number(m[1]), Math.min(Number(m[2]), zip.length - 1)];
    bytesServed += b - a + 1;
    res.writeHead(206, { 'content-range': `bytes ${a}-${b}/${zip.length}`, 'content-length': b - a + 1 });
    res.end(zip.subarray(a, b + 1));
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${(server.address() as any).port}/t.tpz`;
  const src = await httpSource(url);
  assert.ok(src);
  const dir = await mkdtemp(join(tmpdir(), 'hb-zip-'));
  const out = await extract(src!, dir, (n) => (n === 'templates/version.txt' ? 'version.txt' : null));
  server.close();
  assert.equal((await readFile(out[0], 'utf8')), '4.7.2.stable');
  assert.ok(bytesServed < 100000 && zip.length > 400000, `only the end of the archive and one small entry were fetched (${bytesServed} of ${zip.length} bytes)`);
});

test('newest patch release for a minor version', () => {
  const tags = ['4.7-stable', '4.7.1-stable', '4.7.2-stable', '4.8-beta4', '4.6.3-stable', '4.70-stable'];
  assert.equal(pickNewest('4.7', tags), '4.7.2');
  assert.equal(pickNewest('4.6', tags), '4.6.3');
  assert.equal(pickNewest('4.8', tags), null);
  assert.equal(pickNewest('4.5', ['4.5-stable']), '4.5');
});

test('editor download names per platform', () => {
  assert.equal(editorAsset('4.7.2', 'win32', 'x64')!.exe, 'Godot_v4.7.2-stable_win64_console.exe');
  assert.equal(editorAsset('4.7.2', 'linux', 'x64')!.zip, 'Godot_v4.7.2-stable_linux.x86_64.zip');
  assert.equal(editorAsset('4.7.2', 'win32', 'ia32'), null);
});

test('web presets are added once, after the existing ones, with their filters', () => {
  const existing = `[preset.0]

name="Windows Desktop"
platform="Windows Desktop"
include_filter="data/*.json"
exclude_filter="tests/*, tools/*"

[preset.0.options]

binary_format/embed_pck=true
`;
  const first = ensurePresets(existing);
  assert.deepEqual(first.added, ['Web PC', 'Web Mobile']);
  assert.match(first.text, /\[preset\.1\]\n\nname="Web PC"\nplatform="Web"/);
  assert.match(first.text, /\[preset\.2\]\n\nname="Web Mobile"/);
  assert.match(first.text, /include_filter="data\/\*\.json"\nexclude_filter="tests\/\*, tools\/\*, build\/\*"/);
  assert.match(first.text, /variant\/thread_support=false/);
  assert.deepEqual(ensurePresets(first.text).added, []);
  assert.deepEqual(ensurePresets('').added, ['Web PC', 'Web Mobile']);
});

test('project info from project.godot', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hb-gd-'));
  await writeFile(join(dir, 'project.godot'), `config_version=5
[application]
config/name="Age of Tower Defense"
config/features=PackedStringArray("4.7", "GL Compatibility")
[display]
window/size/viewport_width=1920
window/size/viewport_height=1080
`);
  const info = await projectInfo(dir);
  assert.deepEqual(info, { name: 'Age of Tower Defense', minor: '4.7', width: 1920, height: 1080, csharp: false });
});
