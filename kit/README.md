# Homebrewt kit

Build, pack and publish Homebrew Arcade games with Claude Code, inside T3 Code or any terminal.

This is Homebrewt version 1: a kit that runs on the stock T3 Code app. The full Homebrewt app (a rebranded fork of
T3 Code) comes later and ships this kit inside it, so nothing here is throwaway.

## What's in it

| Piece | What it does |
| --- | --- |
| `hb` command | New games, Godot web exports, a play server for the preview pane, size checks, pack builds, resumable pack publishing |
| Templates | Web game and Godot: `homebrewt.json`, `t3.json` project actions, `CLAUDE.md` arcade rules, the arcade connector, a `ship` skill |
| Theme | Lime on near-black for T3 Code |

## Install (Windows, macOS, Linux)

Needs Node 22.18 or newer, Git, Claude Code (signed in), and T3 Code.

```sh
git clone <this repo> homebrewt-kit
cd homebrewt-kit
npm link
hb theme                 # then: t3 theme set homebrewt
hb config supabase-key <EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY from the homebrew-arcade .env>
hb login                 # your Homebrew Arcade account (password, or a code by email)
```

`npm link` matters: Node runs the TypeScript sources directly and won't do that inside `node_modules`.

## Use it

New game: `hb new my-game --title "My Game"`, add the folder as a project in T3 Code, press **Play**.

Existing game (for example a big one): `hb init path/to/game`, add a description to `homebrewt.json`, then:

```sh
hb size     # where it stands against 100 MB and what takes the space
hb pack     # build and check the manifest; nothing is uploaded
hb publish  # upload (resumable, only changed files) and save a private test build
```

## Godot games

```sh
hb init path/to/godot-project   # homebrewt.json, T3 Code actions, CLAUDE.md for Godot
hb export path/to/godot-project # web build(s) into build/web-pc (and build/web-mobile)
hb play path/to/godot-project   # play the web build in the preview pane
```

`hb export` reads the Godot version from `project.godot`, installs that editor into `~/.homebrewt/godot` the first
time, and installs only the web export templates (about 19 MB, pulled out of Godot's 1.3 GB template archive with
range requests). It adds "Web PC" and "Web Mobile" presets (single-threaded, so no special server headers) without
touching your other presets, and writes Godot's log to `.homebrewt/godot.log`. Pin a version with `"godot": "4.7.2"`
in `homebrewt.json`, or point `GODOT` at an editor you already have. GDScript only: Godot can't export C# to the web.

Godot loads a game's whole main `.pck` into memory on the web, so big games need a small main pack plus one pack per
level or area, loaded when the player gets there. The Godot `CLAUDE.md` explains the pattern to Claude.

## Packs

A pack is the game folder plus a manifest (schema 1, `src/pack.ts`, copied unchanged from the arcade so both sides
agree). Chunks:

- The entry file and every file at the top of the folder go in **start**, which must stay under 64 MB.
- Each top-level folder becomes its own chunk (`forest/`, `castle/`, `music/`).
- For a different split, add rules to `homebrewt.json`; the first matching rule wins:

```json
{
  "title": "Iron Grudge",
  "description": "Salvage a sunken fleet before the storm hits.",
  "platforms": ["pc"],
  "tiers": { "pc": "build/pc", "mobile": "build/mobile" },
  "chunks": [
    { "id": "start", "include": ["ui/**"] },
    { "id": "forest", "include": ["levels/forest/**"] }
  ]
}
```

`tiers` is optional; by default every platform uses the game folder itself. Packs are a Studio plan feature.

## Tests

`npm test` covers chunking, manifests, the size report and a full publish against a stand-in arcade (a dropped
part, resume, and an update that sends only the changed file).
