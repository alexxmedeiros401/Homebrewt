// Re-applies the Homebrewt name after merging upstream T3 Code. `--check` only reports;
// `--i18n <upstream-ref>` rebuilds the locale catalogs after `vp run i18n:generate`.
// The README's Upstream section has the full merge routine.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

const FROM = "T3 Code";
const TO = "Homebrewt";
const UPSTREAM_REPOSITORY = "pingdotgg/t3code";
const REPOSITORY = "alexxmedeiros401/homebrewt";

const SCOPE = [
  "apps/web",
  "apps/server",
  "apps/desktop",
  "apps/mobile",
  "packages",
  ".github/triage",
];
const EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mts",
  ".json",
  ".html",
  ".md",
  ".nsh",
  ".svg",
  ".kt",
  ".swift",
]);

// Files that name upstream on purpose: test data, upstream attribution, and package readmes.
const KEEP = new Set([
  "apps/desktop/gnome-extension/feedbackGeometry.test.js",
  "apps/desktop/src/app/DesktopLifecycle.test.ts",
  "apps/desktop/src/app/DesktopLinuxUrlHandler.test.ts",
  "apps/desktop/src/app/DesktopPreReadyPlatform.test.ts",
  "apps/mobile/README.md",
  "apps/mobile/modules/t3-source-text/UPSTREAM.md",
  "apps/mobile/plugins/withAndroidTabletOrientation.test.ts",
  "apps/server/README.md",
  "apps/server/src/orchestration-v2/testkit/ThreadFork.integration.test.ts",
  "apps/server/src/speech/SpeechService.test.ts",
  "apps/web/src/components/mcp/mcpApps.test.ts",
  "packages/client-runtime/src/authorization/remote.test.ts",
  "packages/shared/src/paletteSearch.test.ts",
  "packages/shared/src/remote.ts",
  "packages/shared/src/speech.test.ts",
  "packages/shared/src/t3McpToolPresentation.test.ts",
]);

// Files that point at upstream's repository on purpose (sample data, upstream's model list).
const KEEP_REPOSITORY =
  /\.test\.|\.browser\.|\/fixtures\/|\/scripts\/|package\.json$|sidebarRowPreviewThreads|showcase|ModelManifest\.ts$/;
// Tests whose expectations follow the repository the app reads releases from.
const REPOSITORY_TESTS = new Set([
  ".github/triage/PLAYBOOK.md",
  "apps/mobile/src/features/settings/environment-maintenance.test.ts",
  "apps/server/src/cli/update.test.ts",
  "apps/server/src/cloud/pinnedRuntime.test.ts",
  "apps/web/src/components/GitHubStarPrompt.test.ts",
  "apps/web/src/components/desktopUpdate.logic.test.ts",
  "packages/ssh/src/tunnel.test.ts",
]);

const FIXTURES = "apps/server/src/orchestration-v2/testkit/fixtures/";
const TRANSLATIONS = /\/src\/i18n\/translations\//;

function git(args) {
  return NodeChildProcess.execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 1024 * 1024 * 1024,
  });
}

function renameFixture(file, text) {
  // Whole transcripts for providers whose recorded instructions name the app.
  if (/\/(muse|kiro)_transcript\.ndjson$/.test(file)) return text.replaceAll(FROM, TO);
  if (!file.endsWith("/codex_transcript.ndjson")) return text;
  return text
    .replaceAll(
      `"clientInfo":{"name":"${FROM}","title":"${FROM}"`,
      `"clientInfo":{"name":"${TO}","title":"${TO}"`,
    )
    .replaceAll(`[${FROM}: `, `[${TO}: `)
    .replaceAll(`came through ${FROM}'s tools`, `came through ${TO}'s tools`);
}

function renameSource(file, text) {
  if (KEEP.has(file)) return text;
  let next = text.replaceAll(FROM, TO);
  if (REPOSITORY_TESTS.has(file) || !KEEP_REPOSITORY.test(file)) {
    next = next.replaceAll(UPSTREAM_REPOSITORY, REPOSITORY);
  }
  return next;
}

function renameAll(check) {
  const files = git(["ls-files", "-z", "--", ...SCOPE])
    .split("\0")
    .filter((file) => file !== "" && !TRANSLATIONS.test(file));
  const changed = [];
  for (const file of files) {
    const fixture = file.startsWith(FIXTURES);
    if (!fixture && !EXTENSIONS.has(NodePath.extname(file))) continue;
    const text = NodeFS.readFileSync(file, "utf8");
    const next = fixture ? renameFixture(file, text) : renameSource(file, text);
    if (next === text) continue;
    changed.push(file);
    if (!check) NodeFS.writeFileSync(file, next);
  }
  for (const file of changed) console.log(file);
  console.log(
    `${changed.length} file${changed.length === 1 ? "" : "s"} ${check ? "would change" : "renamed"}.`,
  );
  return changed.length;
}

function renameValue(value, from, to) {
  if (typeof value === "string") return value.replaceAll(from, to);
  if (Array.isArray(value)) return value.map((entry) => renameValue(entry, from, to));
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, renameValue(entry, from, to)]),
    );
  }
  return value;
}

// Catalog keys hash the English text, so a renamed string has a new key. Each key is matched
// back to upstream by its English text, and the upstream translation is carried over renamed.
function carryTranslations(upstreamRef) {
  let missing = 0;
  for (const app of ["apps/web", "apps/mobile", "apps/desktop"]) {
    const directory = `${app}/src/i18n/translations`;
    const english = JSON.parse(NodeFS.readFileSync(`${directory}/en.json`, "utf8"));
    const upstreamEnglish = JSON.parse(git(["show", `${upstreamRef}:${directory}/en.json`]));
    const upstreamKeyByText = new Map(
      Object.entries(upstreamEnglish).map(([key, value]) => [JSON.stringify(value), key]),
    );
    for (const name of NodeFS.readdirSync(directory)) {
      if (!name.endsWith(".json") || name === "en.json") continue;
      const path = `${directory}/${name}`;
      const current = JSON.parse(NodeFS.readFileSync(path, "utf8"));
      const upstream = JSON.parse(git(["show", `${upstreamRef}:${path}`]));
      // Mid-merge the working catalogs are upstream's; Homebrewt's own translations are on HEAD.
      const previous = JSON.parse(git(["show", `HEAD:${path}`]));
      const next = {};
      for (const [key, value] of Object.entries(english)) {
        const upstreamKey = upstreamKeyByText.get(JSON.stringify(renameValue(value, TO, FROM)));
        if (upstreamKey !== undefined && upstreamKey in upstream) {
          next[key] = renameValue(upstream[upstreamKey], FROM, TO);
        } else if (key in current && JSON.stringify(current[key]) !== JSON.stringify(value)) {
          // Already translated here, and upstream has no string with this text.
          next[key] = current[key];
        } else if (key in previous && JSON.stringify(previous[key]) !== JSON.stringify(value)) {
          next[key] = previous[key];
        } else {
          next[key] = value;
          missing += 1;
          console.log(`untranslated: ${path} ${key}`);
        }
      }
      NodeFS.writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`);
    }
  }
  console.log(
    `${missing} untranslated entr${missing === 1 ? "y" : "ies"}. Run \`vp fmt\` on the catalogs.`,
  );
  return missing;
}

const args = process.argv.slice(2);
if (args[0] === "--i18n") {
  const upstreamRef = args[1];
  if (upstreamRef === undefined) {
    console.error("Usage: node scripts/homebrewt-rename.mjs --i18n <upstream-ref>");
    process.exit(2);
  }
  carryTranslations(upstreamRef);
} else {
  const check = args.includes("--check");
  const changed = renameAll(check);
  if (check && changed > 0) process.exit(1);
}
