// "hb size": where a game stands against the arcade's 100 MB line, and what's taking the space.
import { ext } from './pack.ts';
import { fmt, MB, type Found } from './files.ts';

export const HTML_LIMIT = 100 * MB;

const KINDS: [string, string[]][] = [
  ['Images', ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'ktx', 'ktx2', 'basis', 'dds', 'svg']],
  ['Audio', ['mp3', 'ogg', 'wav', 'm4a', 'aac', 'opus', 'flac']],
  ['Video', ['mp4', 'webm']],
  ['3D models', ['glb', 'gltf', 'obj', 'mtl', 'fbx']],
  ['Engine data', ['wasm', 'data', 'pck', 'mem', 'symbols', 'unityweb', 'br', 'gz', 'bin', 'dat', 'pak']],
  ['Code', ['html', 'htm', 'js', 'mjs', 'css', 'json', 'txt', 'xml', 'csv']],
  ['Fonts', ['ttf', 'otf', 'woff', 'woff2']],
];
const kindOf = (path: string) => KINDS.find(([, exts]) => exts.includes(ext(path)))?.[0] ?? 'Other';

export function sizeReport(files: Found[]) {
  const total = files.reduce((s, f) => s + f.bytes, 0);
  const byKind = new Map<string, number>();
  for (const f of files) byKind.set(kindOf(f.path), (byKind.get(kindOf(f.path)) ?? 0) + f.bytes);
  const lines: string[] = [];
  const pct = Math.round((total / HTML_LIMIT) * 100);
  lines.push(`Total: ${fmt(total)} in ${files.length} file(s), ${pct}% of the 100 MB line.`);
  if (total > HTML_LIMIT) lines.push('Lane: installed pack (Studio plan). Over 100 MB, so it installs instead of playing instantly.');
  else if (files.length === 1) lines.push('Lane: HTML game. Plays instantly on every device.');
  else lines.push('Lane: under 100 MB but several files. The instant HTML lane takes one file, so bundle it into one HTML file, or publish it as a pack (Studio plan).');
  lines.push('', 'What takes the space:');
  for (const [kind, bytes] of [...byKind].sort((a, b) => b[1] - a[1])) {
    lines.push(`  ${kind.padEnd(12)} ${fmt(bytes).padStart(9)}  ${Math.round((bytes / Math.max(total, 1)) * 100)}%`);
  }
  lines.push('', 'Biggest files:');
  for (const f of [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 10)) lines.push(`  ${fmt(f.bytes).padStart(9)}  ${f.path}`);
  const tips: string[] = [];
  const raw = files.filter((f) => ['wav', 'flac'].includes(ext(f.path))).reduce((s, f) => s + f.bytes, 0);
  if (raw > 5 * MB) tips.push(`${fmt(raw)} of uncompressed audio (.wav/.flac). As .ogg or .m4a it's usually about a tenth of that.`);
  const png = files.filter((f) => ext(f.path) === 'png' && f.bytes > 1 * MB).reduce((s, f) => s + f.bytes, 0);
  if (png > 10 * MB) tips.push(`${fmt(png)} in large PNGs. WebP is usually several times smaller for photos and painted art.`);
  const video = byKind.get('Video') ?? 0;
  if (video > 20 * MB) tips.push(`${fmt(video)} of video. Re-encoding at a lower bitrate or resolution often halves it.`);
  if (tips.length) lines.push('', 'Easy savings:', ...tips.map((t) => `  - ${t}`));
  return { total, lines };
}
