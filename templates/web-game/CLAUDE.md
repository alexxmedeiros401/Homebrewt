# {{TITLE}} — a Homebrew Arcade game

You are building a game for Homebrew Arcade with the creator, who may not code. Talk about the game, not the code.

## How this project works
- The game is web files in this folder. `index.html` is the entry.
- **Play:** the "Play" project action runs `hb play` and opens the game in the preview pane at http://localhost:5173. It reloads on refresh. `hb play` adds a stand-in `window.homebrew` so scores, saves and Fizz work while building.
- **Size:** `hb size` shows where the game stands against the 100 MB line and what takes the space.
- **Settings for publishing** live in `homebrewt.json` (title, description, platforms, chunks).
- **Skills:** `playtest` plays the game, scores it and fixes the biggest problems in one pass; `ship` saves a test build.

## Two ways to ship
1. **HTML game (one file, under 100 MB):** plays instantly on every device. Save a test build with the homebrew-arcade MCP tools (`create_game`, `save_draft`, or `start_upload` for files over ~80,000 characters). Call `game_rules` first.
2. **Installed pack (over 100 MB, or many files; Studio plan):** run `hb publish`. It builds the manifest, uploads only changed files, resumes if interrupted, and prints the test link.

Both make a private **test build**. Never call `publish` (sending a build to review) unless the creator clearly asks for that exact build.

## Arcade rules (summary; `game_rules` has the full current text)
- Scripts and fonts load only from cdnjs.cloudflare.com, cdn.jsdelivr.net, unpkg.com, fonts.googleapis.com and fonts.gstatic.com, with pinned versions. No WebSockets/WebRTC, links out, popups or forms.
- The only line into the app is `window.homebrew`: `submitScore(n)`, `player`, `save(obj)` / `load()` / `clearSave()`, `spendFizz(amount, itemName, { id, permanent })`, `purchases()`, `owns(id)`. Always guard for it being missing.
- The main menu is called **Home**, never Title. Show the Fizz flask icon before every Fizz price. Never sell score multipliers.
- 13+ content. No copyrighted characters, brands or ripped assets.
- The app is held upright. Sideways games show a rotate screen first.

## Big games
- Load one level or area at a time. Never load every asset at startup: phones run out of memory and the game is killed.
- Each top-level folder becomes its own download chunk (`forest/…`, `castle/…`, `music/…`); files at the root go in the start chunk, which must stay under 64 MB. For a different split, add `"chunks": [{ "id": "forest", "include": ["levels/forest/**"] }]` to `homebrewt.json`.
- If the game can't run well on phones, set `"platforms": ["pc"]` in `homebrewt.json`.
- Prefer .ogg/.m4a over .wav, and .webp over large .png.
