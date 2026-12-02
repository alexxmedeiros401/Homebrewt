// hb: the Homebrewt command line. Every command takes an optional game folder (default: the current folder).
import { cp, mkdir, readFile, readdir, rename, writeFile, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { login, logout, setSetting, whoami } from './auth.ts';
import { buildManifest, CONFIG, readConfig, saveManifest, startChunkAdvice, writeConfig, type HbConfig } from './build.ts';
import { fmt, walk } from './files.ts';
import { exportWeb, isGodotProject, projectInfo } from './godot.ts';
import type { Tier } from './pack.ts';
import { publish } from './publish.ts';
import { serve } from './serve.ts';
import { HTML_LIMIT, sizeReport } from './size.ts';

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const HELP = `Homebrewt (hb) — build, pack and publish Homebrew Arcade games

  hb new <folder> [--title "Name"]   Start a new web game from the template
  hb init [folder]                   Add Homebrewt to an existing game folder (web or Godot)
  hb export [folder] [--debug]       Godot games: export the web build(s) (installs Godot if needed)
  hb play [folder] [--port 5173]     Run the game for the preview pane (stand-in window.homebrew)
  hb size [folder]                   Size against the 100 MB line, and what takes the space
  hb pack [folder]                   Build and check the pack manifest (nothing is uploaded)
  hb publish [folder] [--note "…"]   Upload a pack and save a private test build (Studio plan)
  hb login [email] | logout | whoami Sign in to Homebrew Arcade
  hb config supabase-key <key>       One-time setup: the arcade's public Supabase key
  hb theme                           Install the Homebrewt theme into T3 Code
`;

function parse(argv: string[]) {
  const flags: Record<string, string> = {};
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      flags[k] = v ?? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true');
    } else rest.push(a);
  }
  return { flags, rest };
}

async function copyTemplate(name: string, dest: string, title: string) {
  const src = join(KIT, 'templates', name);
  await cp(src, dest, { recursive: true, errorOnExist: false, force: false });
  for (const f of ['index.html', CONFIG, 'CLAUDE.md']) {
    const p = join(dest, f);
    if (existsSync(p)) await writeFile(p, (await readFile(p, 'utf8')).replaceAll('{{TITLE}}', title));
  }
}

async function addSupportFiles(dir: string, template: string, title: string) {
  for (const f of ['t3.json', 'CLAUDE.md', '.mcp.json']) {
    const target = join(dir, f);
    if (existsSync(target)) continue;
    await copyFile(join(KIT, 'templates', template, f), target);
    if (f === 'CLAUDE.md') await writeFile(target, (await readFile(target, 'utf8')).replaceAll('{{TITLE}}', title));
  }
  await cp(join(KIT, 'templates', template, '.claude'), join(dir, '.claude'), { recursive: true, force: false });
}

async function godotConfig(dir: string, flags: Record<string, string>): Promise<HbConfig> {
  const info = await projectInfo(dir);
  return {
    title: flags.title ?? info.name,
    description: '',
    orientation: info.width > info.height ? 'sideways' : 'upright',
    entry: 'index.html',
    platforms: ['pc'],
    tiers: { pc: 'build/web-pc' },
  };
}

async function main() {
  const [cmd = 'help', ...args] = process.argv.slice(2);
  const { flags, rest } = parse(args);
  const dir = resolve(rest[0] ?? '.');

  switch (cmd) {
    case 'new': {
      if (!rest[0]) throw new Error('Usage: hb new <folder> [--title "Name"]');
      if (existsSync(dir) && (await readdir(dir)).length) throw new Error(`${dir} isn't empty.`);
      const title = flags.title ?? basename(dir);
      await mkdir(dir, { recursive: true });
      await copyTemplate('web-game', dir, title);
      console.log(`Made "${title}" in ${dir}.\nAdd that folder as a project in T3 Code and use the Play action, or run: hb play "${dir}"`);
      return;
    }
    case 'init': {
      if (existsSync(join(dir, CONFIG))) throw new Error(`${CONFIG} already exists here.`);
      if (isGodotProject(dir)) {
        const cfg = await godotConfig(dir, flags);
        await writeConfig(dir, cfg);
        await addSupportFiles(dir, 'godot', cfg.title);
        console.log(`Added Homebrewt to "${cfg.title}" (Godot, ${cfg.orientation}, PC-only to start).`);
        console.log('Next: add a 20–500 character description to homebrewt.json, then run "hb export".');
        return;
      }
      const files = await walk(dir);
      const total = files.reduce((s, f) => s + f.bytes, 0);
      const entry = files.find((f) => f.path === 'index.html')?.path ?? files.find((f) => /\.html?$/i.test(f.path) && !f.path.includes('/'))?.path;
      if (!entry) throw new Error('No HTML file at the top of this folder. Point hb at the folder that holds the game\'s index.html (or a Godot project).');
      const cfg: HbConfig = { title: flags.title ?? basename(dir), description: '', entry, platforms: total > HTML_LIMIT ? ['pc'] : ['pc', 'mobile'] };
      await writeConfig(dir, cfg);
      await addSupportFiles(dir, 'web-game', cfg.title);
      console.log(`Added Homebrewt to "${cfg.title}" (${fmt(total)}, entry ${entry}).`);
      if (total > HTML_LIMIT) console.log('It\'s over 100 MB, so it starts as PC-only. Switch "platforms" in homebrewt.json once it runs well on phones.');
      console.log('Next: add a 20–500 character description to homebrewt.json, then run "hb pack".');
      return;
    }
    case 'export': {
      if (!isGodotProject(dir)) throw new Error('hb export is for Godot projects (no project.godot here). Web games need no export step.');
      if (!existsSync(join(dir, CONFIG))) {
        await writeConfig(dir, await godotConfig(dir, flags));
        console.log(`Made ${CONFIG} (PC-only to start).`);
      }
      const cfg = await readConfig(dir);
      const tiers = (cfg.platforms ?? ['pc']).filter((t): t is Tier => t === 'pc' || t === 'mobile');
      const r = await exportWeb(dir, tiers, { version: cfg.godot, debug: flags.debug === 'true' });
      const wanted = Object.fromEntries(tiers.map((t) => [t, `build/web-${t}`]));
      if (JSON.stringify(cfg.tiers ?? {}) !== JSON.stringify(wanted)) {
        cfg.tiers = wanted;
        await writeConfig(dir, cfg);
      }
      for (const [tier, folder] of Object.entries(r.folders)) {
        const files = await walk(join(dir, folder!));
        console.log(`${tier}: ${fmt(files.reduce((s, f) => s + f.bytes, 0))} in ${folder}`);
      }
      console.log(`\nExported with Godot ${r.version}. Next: "hb play" to try it, "hb pack" to check the pack.`);
      return;
    }
    case 'play': {
      const cfg = existsSync(join(dir, CONFIG)) ? await readConfig(dir) : null;
      const tierDir = cfg?.tiers?.pc ?? cfg?.tiers?.mobile ?? '.';
      if (isGodotProject(dir) && !existsSync(join(resolve(dir, tierDir), cfg?.entry ?? 'index.html'))) {
        throw new Error('No web build yet. Run "hb export" first.');
      }
      const port = Number(flags.port ?? 5173);
      await serve(resolve(dir, tierDir), cfg?.entry ?? 'index.html', port);
      console.log(`Playing ${cfg?.title ?? basename(dir)} at http://localhost:${port}  (Ctrl+C to stop)`);
      return;
    }
    case 'size': {
      const cfg = existsSync(join(dir, CONFIG)) ? await readConfig(dir) : null;
      const tiers = Object.entries(cfg?.tiers ?? { pc: '.' });
      for (const [tier, sub] of tiers) {
        if (tiers.length > 1) console.log(`\n== ${tier} ==`);
        console.log(sizeReport(await walk(resolve(dir, sub!))).lines.join('\n'));
      }
      return;
    }
    case 'pack': {
      const cfg = await readConfig(dir);
      const built = await buildManifest(dir, cfg, 1);
      for (const [tier, t] of Object.entries(built.manifest.tiers)) {
        console.log(`${tier}: ${fmt(t!.total_bytes)} in ${t!.chunks.length} chunk(s)`);
        for (const c of t!.chunks) console.log(`  ${c.id.padEnd(24)} ${fmt(c.files.reduce((s, f) => s + f.bytes, 0)).padStart(9)}  ${c.files.length} file(s)`);
      }
      if (built.errors.length) {
        console.log(`\nProblems:\n- ${built.errors.join('\n- ')}`);
        const advice = startChunkAdvice(built.manifest);
        if (advice.length) console.log(`\n${advice.join('\n')}`);
        process.exitCode = 1;
        return;
      }
      await saveManifest(dir, built.manifest);
      console.log('\nThe pack checks out. Manifest saved to .homebrewt/manifest.json. "hb publish" uploads it.');
      return;
    }
    case 'publish': {
      const r = await publish(dir, { note: flags.note });
      console.log(`\nTest build saved. Open it in the Homebrew Arcade app:\n  ${r.test_link}`);
      if (r.findings.length) {
        console.log('\nThe rule scan flagged these for a person to check:');
        for (const f of r.findings as { file: string; text: string }[]) console.log(`  - ${f.file}: ${f.text}`);
      }
      console.log('\nIt\'s private until you publish it from the app or ask Claude to.');
      return;
    }
    case 'login':
      console.log(`Signed in as ${await login(rest[0])}.`);
      return;
    case 'logout':
      await logout();
      console.log('Signed out.');
      return;
    case 'whoami':
      console.log((await whoami()) ?? 'Not signed in.');
      return;
    case 'config': {
      const [name, value] = rest;
      if (!['supabase-key', 'supabase-url'].includes(name) || !value) throw new Error('Usage: hb config supabase-key <key>');
      await setSetting(name as 'supabase-key' | 'supabase-url', value);
      console.log('Saved.');
      return;
    }
    case 'theme': {
      const base = process.env.T3CODE_HOME ?? join(homedir(), '.t3');
      const themes = join(base, 'userdata', 'themes');
      await mkdir(themes, { recursive: true });
      const tmp = join(themes, 'homebrewt.json.tmp');
      await copyFile(join(KIT, 'themes', 'homebrewt.json'), tmp);
      await rename(tmp, join(themes, 'homebrewt.json'));
      console.log('Installed. Turn it on with: t3 theme set homebrewt  (or Settings → Appearance)');
      return;
    }
    default:
      console.log(HELP);
  }
}

main().catch((e) => {
  console.error(`\n${(e as Error).message}`);
  process.exitCode = 1;
});
