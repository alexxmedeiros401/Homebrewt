// Walks a game folder and hashes its files. Paths in manifests always use "/".
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

export type Found = { path: string; abs: string; bytes: number };

/** Never part of a game: tool state, version control, OS junk, the Homebrewt config itself, and Godot editor
 *  import metadata (*.import), which Godot writes next to images exported inside a project folder. */
const SKIP_NAMES = new Set(['node_modules', 'Thumbs.db', 'desktop.ini', 'homebrewt.json', 't3.json', 'CLAUDE.md', 'AGENTS.md']);

export async function walk(root: string): Promise<Found[]> {
  const out: Found[] = [];
  async function go(dir: string) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      if (e.name.startsWith('.') || SKIP_NAMES.has(e.name) || e.name.endsWith('.import')) continue;
      const abs = join(dir, e.name);
      if (e.isDirectory()) await go(abs);
      else if (e.isFile()) {
        const s = await stat(abs);
        out.push({ path: relative(root, abs).split(sep).join('/'), abs, bytes: s.size });
      }
    }
  }
  await go(root);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export function hashFile(abs: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256');
    createReadStream(abs)
      .on('data', (d) => h.update(d))
      .on('error', reject)
      .on('end', () => resolve(h.digest('hex')));
  });
}

/** Simple globs: "*" within a folder, "**" across folders, "?" one character. Matched against the whole path. */
export function globToRegExp(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          re += '(?:.*/)?';
          i += 2;
        } else {
          re += '.*';
          i += 1;
        }
      } else re += '[^/]*';
    } else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export const MB = 1024 * 1024;
export const fmt = (n: number) =>
  n >= 1024 * MB ? `${(n / (1024 * MB)).toFixed(2)} GB` : n >= MB ? `${(n / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
