// "hb play": serves a game folder for T3 Code's preview pane (or any browser) with a stand-in window.homebrew,
// so scores, saves and Fizz calls work while building. The real bridge is injected by the arcade app.
import { createServer } from 'node:http';
import { existsSync, statSync, createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { mimeOf } from './pack.ts';

export const STUB = `if (!window.homebrew) {
  const KEY = 'hb-dev-save:' + location.pathname;
  const owned = new Set(JSON.parse(localStorage.getItem('hb-dev-owned') || '[]'));
  window.homebrew = Object.freeze({
    dev: true,
    fizzIcon: null,
    player: { id: 'dev', username: 'dev', displayName: 'Dev Player', badge: null, flair: null },
    submitScore(n) { console.log('[homebrew dev] submitScore', n); },
    save(obj) { localStorage.setItem(KEY, JSON.stringify(obj)); },
    load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
    clearSave() { localStorage.removeItem(KEY); },
    async spendFizz(amount, itemName, opts) {
      console.log('[homebrew dev] spendFizz', amount, itemName, opts);
      if (opts && opts.permanent && opts.id) {
        if (owned.has(opts.id)) return { ok: false, reason: 'owned' };
        owned.add(opts.id);
        localStorage.setItem('hb-dev-owned', JSON.stringify([...owned]));
      }
      return { ok: true };
    },
    purchases() { return [...owned]; },
    owns(id) { return owned.has(id); },
  });
  console.log('[homebrew dev] Using the Homebrewt stand-in bridge. Nothing here reaches the arcade.');
}`;

/** Unity and some engines ship pre-compressed files (game.data.br, game.wasm.gz). */
function encodingOf(path: string): { encoding: string | null; typePath: string } {
  if (path.endsWith('.br')) return { encoding: 'br', typePath: path.slice(0, -3) };
  if (path.endsWith('.gz')) return { encoding: 'gzip', typePath: path.slice(0, -3) };
  return { encoding: null, typePath: path };
}

export function injectStub(html: string) {
  const tag = '<script src="/__homebrewt/stub.js"></script>';
  const head = html.match(/<head[^>]*>/i);
  if (head) return html.replace(head[0], `${head[0]}\n${tag}`);
  return tag + '\n' + html;
}

export function serve(rootDir: string, entry = 'index.html', port = 5173) {
  const root = resolve(rootDir);
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname === '/__homebrewt/stub.js') {
        res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' });
        return res.end(STUB);
      }
      let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
      if (!rel || rel.endsWith('/')) rel += rel ? 'index.html' : entry;
      const abs = normalize(join(root, rel));
      if (abs !== root && !abs.startsWith(root + sep)) {
        res.writeHead(403);
        return res.end('Outside the game folder.');
      }
      if (!existsSync(abs) || !statSync(abs).isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        return res.end(`Not found: ${rel}`);
      }
      const { encoding, typePath } = encodingOf(abs);
      const headers: Record<string, string> = { 'content-type': mimeOf(typePath), 'cache-control': 'no-store' };
      if (encoding) headers['content-encoding'] = encoding;
      if (!encoding && ['.html', '.htm'].includes(extname(abs).toLowerCase())) {
        res.writeHead(200, headers);
        return res.end(injectStub(await readFile(abs, 'utf8')));
      }
      headers['content-length'] = String(statSync(abs).size);
      res.writeHead(200, headers);
      createReadStream(abs).pipe(res);
    } catch (e) {
      res.writeHead(500);
      res.end(String((e as Error).message));
    }
  });
  return new Promise<typeof server>((ok, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => ok(server));
  });
}
