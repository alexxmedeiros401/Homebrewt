---
name: ship
description: Save a Homebrew Arcade test build of this game. Use when the creator says "ship it", "save a test build", "put it on the arcade" or "let me try it on my phone".
---

# Ship a test build

1. Run `hb size` and read the lane it reports.
2. **HTML game lane** (one file, under 100 MB):
   - Call the homebrew-arcade `game_rules` tool if you haven't this session, and fix anything the game breaks.
   - New game: `create_game`. Existing game (`game_id` in `homebrewt.json`): `save_draft`. For files over ~80,000 characters, use `start_upload` and run the `curl -T` command it gives you.
   - Save the returned game id into `homebrewt.json` as `game_id` if it isn't there.
3. **Pack lane** (over 100 MB or many files):
   - Make sure `homebrewt.json` has a title and a 20–500 character description.
   - Run `hb publish --note "<what changed, in player words>"`. If it says "Not signed in", ask the creator to run `hb login` in the terminal.
   - If the rule scan blocks the build, fix each finding and run it again. Uploads resume; only changed files are sent.
4. Give the creator the test link and ask them to open it in the Homebrew Arcade app.
5. Do not send the build to review (`publish`) unless the creator explicitly asks to publish this build. Then write a short player-facing update note and confirm it with them first.
