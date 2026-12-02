# {{TITLE}} — a Godot game for Homebrew Arcade

You are building a Godot game with the creator, who may not code. Talk about the game, not the code.

## How this project works
- It's a Godot project (GDScript). The arcade runs it as a web build in a sandbox on PC and phones.
- **Export:** `hb export` (the "Export web build" action) installs the matching Godot and its web templates if needed, adds the "Web PC" / "Web Mobile" presets, and exports to `build/web-pc` (and `build/web-mobile` when `homebrewt.json` lists the mobile platform). Godot's log is in `.homebrewt/godot.log`; Godot can exit cleanly after a script error, so read the log.
- **Play:** `hb play` (the "Play web build" action) serves the last web build in the preview pane with a stand-in `window.homebrew`. Re-export after changes.
- **Size and pack:** `hb size`, then `hb pack`. Settings live in `homebrewt.json`.
- **Skills:** `playtest` plays the game, scores it and fixes the biggest problems in one pass; `ship` saves a test build.

## Web rules for Godot games
- GDScript only. Godot can't export C# to the web.
- Single-threaded web export (the presets are set up this way) so the game runs without special server headers.
- Use the GL Compatibility renderer. Forward+ and Mobile renderers don't run on the web.
- To reach the arcade, call `window.homebrew` through `JavaScriptBridge` (`JavaScriptBridge.get_interface("homebrew")`), and check it exists first. Only on web builds (`OS.has_feature("web")`).

## Big games
- Godot loads the whole main `.pck` into memory on the web, so a big game must not ship as one pck.
- Keep the main pck small (code, menus, shared assets). Put each level or area in its own pack, exported with `--export-pack` and export filters, and load it with `ProjectSettings.load_resource_pack()` when the player enters it (fetch it from the game's own folder by relative URL first).
- The arcade's first download (the `start` chunk) holds the engine (~38 MB) plus the main pck and must stay under 64 MB.
- Keep an art budget: 512 px textures for small props, no normal maps where the camera can't see the detail, light meshes for decor.
- If the game can't run well on phones, keep `"platforms": ["pc"]` in `homebrewt.json`.

## Arcade rules (summary; the homebrew-arcade `game_rules` tool has the full current text)
- The game can only reach its own files. No other hosts, links out, popups or forms.
- The main menu is called **Home**, never Title. Show the Fizz flask icon before every Fizz price. Never sell score multipliers.
- 13+ content. No copyrighted characters, brands or ripped assets.
- Saving a test build (`hb publish`) is private. Never send a build to review (`publish`) unless the creator clearly asks for that exact build.
