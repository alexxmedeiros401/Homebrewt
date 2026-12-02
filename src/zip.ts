// A small zip reader that works over any random-access source: a local file, or a URL that supports HTTP range
// requests. The range path lets hb pull the two web templates out of Godot's 1.3 GB export-template archive by
// downloading only those entries (~20 MB) instead of the whole file.
import { open } from 'node:fs/promises';
import { mkdir, writeFile, chmod } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { inflateRawSync } from 'node:zlib';

export type Source = { size: number; read: (offset: number, length: number) => Promise<Buffer>; close?: () => Promise<void> };
export type Entry = { name: string; method: number; compressedSize: number; size: number; localOffset: number; mode: number };

export async function fileSource(path: string): Promise<Source> {
  const fh = await open(path, 'r');
  const { size } = await fh.stat();
  return {
    size,
    read: async (offset, length) => {
      const buf = Buffer.alloc(length);
      const { bytesRead } = await fh.read(buf, 0, length, offset);
      return buf.subarray(0, bytesRead);
    },
    close: () => fh.close(),
  };
}

/** A URL read with Range requests. Returns null when the server won't do ranges (then download the whole file). */
export async function httpSource(url: string): Promise<Source | null> {
  const probe = await fetch(url, { headers: { range: 'bytes=0-0' }, redirect: 'follow' });
  const range = probe.headers.get('content-range');
  await probe.arrayBuffer().catch(() => {});
  if (probe.status !== 206 || !range) return null;
  const size = Number(range.split('/')[1]);
  if (!Number.isFinite(size)) return null;
  const finalUrl = probe.url || url;
  return {
    size,
    read: async (offset, length) => {
      const end = Math.min(size, offset + length) - 1;
      const res = await fetch(finalUrl, { headers: { range: `bytes=${offset}-${end}` } });
      if (res.status !== 206) throw new Error(`Range request refused (${res.status}).`);
      return Buffer.from(await res.arrayBuffer());
    },
  };
}

export async function listEntries(src: Source): Promise<Entry[]> {
  const tailLen = Math.min(src.size, 65557);
  const tail = await src.read(src.size - tailLen, tailLen);
  const eocd = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('Not a zip file.');
  let count = tail.readUInt16LE(eocd + 10);
  let cdSize = tail.readUInt32LE(eocd + 12);
  let cdOffset = tail.readUInt32LE(eocd + 16);
  if (cdOffset === 0xffffffff || count === 0xffff) {
    const loc = tail.lastIndexOf(Buffer.from([0x50, 0x4b, 0x06, 0x07]));
    if (loc < 0) throw new Error('Zip64 archive without a locator.');
    const z64 = await src.read(Number(tail.readBigUInt64LE(loc + 8)), 56);
    count = Number(z64.readBigUInt64LE(32));
    cdSize = Number(z64.readBigUInt64LE(40));
    cdOffset = Number(z64.readBigUInt64LE(48));
  }
  const cd = await src.read(cdOffset, cdSize);
  const out: Entry[] = [];
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (cd.readUInt32LE(p) !== 0x02014b50) throw new Error('Corrupt zip directory.');
    const method = cd.readUInt16LE(p + 10);
    let compressedSize = cd.readUInt32LE(p + 20);
    let size = cd.readUInt32LE(p + 24);
    const nameLen = cd.readUInt16LE(p + 28);
    const extraLen = cd.readUInt16LE(p + 30);
    const commentLen = cd.readUInt16LE(p + 32);
    const mode = (cd.readUInt32LE(p + 38) >>> 16) & 0o777;
    let localOffset = cd.readUInt32LE(p + 42);
    const name = cd.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    let e = p + 46 + nameLen;
    const extraEnd = e + extraLen;
    while (e + 4 <= extraEnd) {
      const id = cd.readUInt16LE(e);
      const len = cd.readUInt16LE(e + 2);
      if (id === 0x0001) {
        let q = e + 4;
        if (size === 0xffffffff) { size = Number(cd.readBigUInt64LE(q)); q += 8; }
        if (compressedSize === 0xffffffff) { compressedSize = Number(cd.readBigUInt64LE(q)); q += 8; }
        if (localOffset === 0xffffffff) localOffset = Number(cd.readBigUInt64LE(q));
      }
      e += 4 + len;
    }
    out.push({ name, method, compressedSize, size, localOffset, mode });
    p = extraEnd + commentLen;
  }
  return out;
}

export async function readEntry(src: Source, entry: Entry): Promise<Buffer> {
  const head = await src.read(entry.localOffset, 30);
  if (head.readUInt32LE(0) !== 0x04034b50) throw new Error(`Corrupt zip entry ${entry.name}.`);
  const start = entry.localOffset + 30 + head.readUInt16LE(26) + head.readUInt16LE(28);
  const raw = await src.read(start, entry.compressedSize);
  if (entry.method === 0) return raw;
  if (entry.method === 8) return inflateRawSync(raw);
  throw new Error(`${entry.name} uses an unsupported compression method (${entry.method}).`);
}

/** Extracts entries into a folder, keeping Unix execute bits. `pick` chooses entries and may rename them. */
export async function extract(src: Source, dest: string, pick: (name: string) => string | null = (n) => n) {
  const written: string[] = [];
  for (const entry of await listEntries(src)) {
    if (entry.name.endsWith('/')) continue;
    const rel = pick(entry.name);
    if (!rel || rel.split(/[\\/]/).includes('..')) continue;
    const target = join(dest, rel);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, await readEntry(src, entry));
    if (entry.mode & 0o111) await chmod(target, 0o755).catch(() => {});
    written.push(target);
  }
  return written;
}
