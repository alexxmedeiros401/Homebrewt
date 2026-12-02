// Godot adapter: finds or installs the matching Godot editor and web export templates, adds web export presets,
// and exports the game to the web folders a pack is built from. GDScript projects only: Godot's C# can't target the web.
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { hbHome } from './auth.ts';
import type { Tier } from './pack.ts';
import { extract, fileSource, httpSource, listEntries } from './zip.ts';

type Log = (line: string) => void;
const RELEASES = 'https://github.com/godotengine/godot/releases/download';

export const isGodotProject = (dir: string) => existsSync(join(dir, 'project.godot'));

export async function projectInfo(dir: string) {
  const text = await readFile(join(dir, 'project.godot'), 'utf8');
  const get = (key: string) => text.match(new RegExp(`^${key.replace('/', '\\/')}=(.*)$`, 'm'))?.[1]?.trim();
  const name = get('config/name')?.replace(/^"|"$/g, '') ?? 'Untitled';
  const minor = get('config/features')?.match(/"(\d+\.\d+)"/)?.[1] ?? null;
  const width = Number(get('window/size/viewport_width') ?? 1152);
  const height = Number(get('window/size/viewport_height') ?? 648);
  const csharp = (await readdir(dir)).some((f) => f.endsWith('.csproj') || f.endsWith('.sln'));
  return { name, minor, width, height, csharp };
}

/** "4.7" → newest "4.7.x" stable release, cached. An explicit version (homebrewt.json "godot") wins. */
export async function resolveVersion(minor: string | null, explicit?: string): Promise<string> {
  if (explicit) return explicit;
  if (process.env.HOMEBREWT_GODOT_VERSION) return process.env.HOMEBREWT_GODOT_VERSION;
  if (!minor) throw new Error('project.godot doesn\'t say which Godot version it uses. Add "godot": "4.x.y" to homebrewt.json.');
  const cachePath = join(hbHome(), 'godot', 'versions.json');
  const cache = existsSync(cachePath) ? (JSON.parse(await readFile(cachePath, 'utf8')) as Record<string, { v: string; at: number }>) : {};
  const hit = cache[minor];
  if (hit && Date.now() - hit.at < 7 * 864e5) return hit.v;
  try {
    const res = await fetch('https://api.github.com/repos/godotengine/godot/releases?per_page=100', { headers: { accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(String(res.status));
    const tags = ((await res.json()) as { tag_name: string }[]).map((r) => r.tag_name);
    const v = pickNewest(minor, tags);
    if (!v) throw new Error(`no ${minor} release`);
    cache[minor] = { v, at: Date.now() };
    await mkdir(join(hbHome(), 'godot'), { recursive: true });
    await writeFile(cachePath, JSON.stringify(cache, null, 2));
    return v;
  } catch (e) {
    if (hit) return hit.v;
    throw new Error(`Couldn't look up the newest Godot ${minor} release (${(e as Error).message}). Add "godot": "${minor}.x" to homebrewt.json.`);
  }
}

export function pickNewest(minor: string, tags: string[]) {
  const re = new RegExp(`^${minor.replace('.', '\\.')}(?:\\.(\\d+))?-stable$`);
  const found = tags.map((t) => t.match(re)).filter((m): m is RegExpMatchArray => !!m).map((m) => Number(m[1] ?? 0));
  if (!found.length) return null;
  const patch = Math.max(...found);
  return patch ? `${minor}.${patch}` : minor;
}

export function editorAsset(v: string, platform = process.platform, arch = process.arch) {
  const base = `Godot_v${v}-stable`;
  if (platform === 'win32' && arch === 'x64') return { zip: `${base}_win64.exe.zip`, exe: `${base}_win64_console.exe` };
  if (platform === 'linux' && arch === 'x64') return { zip: `${base}_linux.x86_64.zip`, exe: `${base}_linux.x86_64` };
  if (platform === 'linux' && arch === 'arm64') return { zip: `${base}_linux.arm64.zip`, exe: `${base}_linux.arm64` };
  if (platform === 'darwin') return { zip: `${base}_macos.universal.zip`, exe: 'Godot.app/Contents/MacOS/Godot' };
  return null;
}

export function templatesDir(v: string) {
  if (process.env.HOMEBREWT_GODOT_TEMPLATES) return join(process.env.HOMEBREWT_GODOT_TEMPLATES, `${v}.stable`);
  const base =
    process.platform === 'win32'
      ? join(process.env.APPDATA ?? join(homedir(), 'AppData', 'Roaming'), 'Godot')
      : process.platform === 'darwin'
        ? join(homedir(), 'Library', 'Application Support', 'Godot')
        : join(process.env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'), 'godot');
  return join(base, 'export_templates', `${v}.stable`);
}

async function download(url: string, to: string, log: Log) {
  log(`  downloading ${url.split('/').pop()}…`);
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status}): ${url}`);
  await pipeline(Readable.fromWeb(res.body as any), createWriteStream(to));
}

/** The Godot editor binary: $GODOT, or a copy Homebrewt keeps in ~/.homebrewt/godot/<version>. */
export async function ensureGodot(v: string, log: Log): Promise<string> {
  if (process.env.GODOT) return process.env.GODOT;
  const asset = editorAsset(v);
  if (!asset) throw new Error(`Homebrewt can't install Godot on ${process.platform}/${process.arch}. Install Godot ${v} and set GODOT to its path.`);
  const dir = join(hbHome(), 'godot', v);
  const exe = join(dir, asset.exe);
  if (existsSync(exe)) return exe;
  log(`Installing Godot ${v} for Homebrewt (one time).`);
  await mkdir(dir, { recursive: true });
  const zip = join(dir, 'editor.zip');
  await download(`${RELEASES}/${v}-stable/${asset.zip}`, zip, log);
  const src = await fileSource(zip);
  try {
    await extract(src, dir);
  } finally {
    await src.close?.();
    await unlink(zip).catch(() => {});
  }
  if (!existsSync(exe)) throw new Error(`Godot ${v} unpacked, but ${asset.exe} wasn't in it.`);
  return exe;
}

const WEB_TEMPLATES = ['web_nothreads_release.zip', 'web_nothreads_debug.zip', 'version.txt'];

/** Only the web templates, pulled out of the 1.3 GB template archive with range requests when the host allows. */
export async function ensureWebTemplates(v: string, log: Log) {
  const dir = templatesDir(v);
  if (WEB_TEMPLATES.every((f) => existsSync(join(dir, f)))) return dir;
  log(`Installing Godot ${v} web export templates (one time).`);
  await mkdir(dir, { recursive: true });
  const url = `${RELEASES}/${v}-stable/Godot_v${v}-stable_export_templates.tpz`;
  const pick = (name: string) => (WEB_TEMPLATES.includes(name.replace(/^templates\//, '')) ? name.replace(/^templates\//, '') : null);
  let src = await httpSource(url).catch(() => null);
  let tmp: string | null = null;
  if (!src) {
    tmp = join(dir, 'templates.tpz');
    log('  the download host doesn\'t support partial downloads, so this fetches the whole 1.3 GB archive');
    await download(url, tmp, log);
    src = await fileSource(tmp);
  } else {
    const wanted = (await listEntries(src)).filter((e) => pick(e.name));
    log(`  fetching ${wanted.length} files (${Math.round(wanted.reduce((s, e) => s + e.compressedSize, 0) / 1048576)} MB) from the template archive`);
  }
  try {
    await extract(src, dir, pick);
  } finally {
    await src.close?.();
    if (tmp) await unlink(tmp).catch(() => {});
  }
  if (!WEB_TEMPLATES.every((f) => existsSync(join(dir, f)))) throw new Error(`Godot ${v}'s template archive had no web templates.`);
  return dir;
}

export const WEB_PRESETS: Record<Tier, string> = { pc: 'Web PC', mobile: 'Web Mobile' };

/** Adds the "Web PC" / "Web Mobile" presets if missing. Copies include/exclude filters from the first existing preset,
 *  so non-resource files the game reads (JSON data and so on) are exported the same way as on other platforms. */
export function ensurePresets(text: string): { text: string; added: string[] } {
  const names = [...text.matchAll(/^name="(.*)"$/gm)].map((m) => m[1]);
  const indexes = [...text.matchAll(/^\[preset\.(\d+)\]$/gm)].map((m) => Number(m[1]));
  const firstInclude = text.match(/^include_filter="(.*)"$/m)?.[1] ?? '';
  const firstExclude = text.match(/^exclude_filter="(.*)"$/m)?.[1] ?? '';
  const exclude = [firstExclude, 'build/*'].filter(Boolean).join(', ');
  let next = indexes.length ? Math.max(...indexes) + 1 : 0;
  const added: string[] = [];
  let out = text.replace(/\s*$/, '');
  for (const [tier, name] of Object.entries(WEB_PRESETS)) {
    if (names.includes(name)) continue;
    const i = next++;
    out += `${out ? '\n\n' : ''}[preset.${i}]

name="${name}"
platform="Web"
runnable=false
export_filter="all_resources"
include_filter="${firstInclude}"
exclude_filter="${exclude}"
export_path="build/web-${tier}/index.html"

[preset.${i}.options]

variant/extensions_support=false
variant/thread_support=false
vram_texture_compression/for_desktop=${tier === 'pc'}
vram_texture_compression/for_mobile=${tier === 'mobile'}
html/canvas_resize_policy=2
html/focus_canvas_on_start=true
progressive_web_app/enabled=false`;
    added.push(name);
  }
  return { text: out + '\n', added };
}

function run(exe: string, args: string[], logFile: string): Promise<{ code: number; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const out = createWriteStream(logFile, { flags: 'a' });
    let tail = '';
    const keep = (d: Buffer) => {
      out.write(d);
      tail = (tail + d.toString()).slice(-20000);
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('error', reject);
    child.on('close', (code) => {
      out.end();
      resolve({ code: code ?? 1, output: tail });
    });
  });
}

/** Godot can exit 0 after a script error, so the log is checked too. */
function problems(output: string) {
  return output
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split('\n')
    .filter((l) => /SCRIPT ERROR|^ERROR:|Parse Error|Failed to export|export template/i.test(l))
    .slice(0, 12);
}

export async function exportWeb(dir: string, tiers: Tier[], opts: { version?: string; debug?: boolean; log?: Log } = {}) {
  const log = opts.log ?? ((l: string) => console.log(l));
  const info = await projectInfo(dir);
  if (info.csharp) throw new Error('This is a C# Godot project. Godot can\'t export C# games to the web yet; only GDScript games can go on the arcade.');
  const v = await resolveVersion(info.minor, opts.version);
  const godot = await ensureGodot(v, log);
  await ensureWebTemplates(v, log);

  const presetsPath = join(dir, 'export_presets.cfg');
  const before = existsSync(presetsPath) ? await readFile(presetsPath, 'utf8') : '';
  const { text, added } = ensurePresets(before);
  if (added.length) {
    await writeFile(presetsPath, text);
    log(`Added export presets: ${added.join(', ')}.`);
  }
  await mkdir(join(dir, 'build'), { recursive: true });
  await writeFile(join(dir, 'build', '.gdignore'), '');
  await mkdir(join(dir, '.homebrewt'), { recursive: true });
  const logFile = join(dir, '.homebrewt', 'godot.log');
  await writeFile(logFile, '');

  log(`Importing assets with Godot ${v}…`);
  const imp = await run(godot, ['--headless', '--path', dir, '--import'], logFile);
  if (imp.code !== 0) throw new Error(`Godot's import failed. Details in .homebrewt/godot.log:\n${problems(imp.output).join('\n')}`);

  const out: Partial<Record<Tier, string>> = {};
  for (const tier of tiers) {
    const folder = join(dir, 'build', `web-${tier}`);
    await rm(folder, { recursive: true, force: true });
    await mkdir(folder, { recursive: true });
    log(`Exporting ${WEB_PRESETS[tier]}…`);
    const r = await run(godot, ['--headless', '--path', dir, opts.debug ? '--export-debug' : '--export-release', WEB_PRESETS[tier], join(folder, 'index.html')], logFile);
    const bad = problems(r.output);
    if (r.code !== 0 || !existsSync(join(folder, 'index.html')) || !existsSync(join(folder, 'index.pck'))) {
      throw new Error(`The ${WEB_PRESETS[tier]} export failed. Details in .homebrewt/godot.log:\n${bad.join('\n')}`);
    }
    if (bad.length) log(`  Godot reported problems (see .homebrewt/godot.log):\n  ${bad.join('\n  ')}`);
    out[tier] = `build/web-${tier}`;
  }
  return { version: v, folders: out };
}
