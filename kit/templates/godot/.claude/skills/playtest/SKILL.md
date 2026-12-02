---
name: playtest
description: Play the game in a browser, score it, and fix the biggest problems in one short pass. Use when the creator says "playtest", "test my game", "polish this", "what's wrong with it", "anvil" or "make it better".
---

# Playtest and polish pass

One pass = play → score → fix the top problems → play again → hand over. Improve the game; never replace its identity.

## 1. Run it
- Godot project: `hb export` first (Godot web builds don't update until exported). Then `hb play` for any game; it serves at http://localhost:5173 with a stand-in `window.homebrew` (scores, saves and Fizz log to the console and never reach the arcade).
- Open that URL with your browser tools: T3 Code's `preview_*` tools when you have them, otherwise Playwright with Chromium. Games draw on a canvas, so drive them with screenshots and clicks or keys at coordinates, not accessibility snapshots.
- Test the viewport players will use: landscape 844×390 for Sideways games, portrait 390×844 for Upright ones, plus 1280×720 for PC.
- If you can't open a browser, say so in one line and do a careful read of the code instead.

## 2. Play for real
Play at least 60 seconds with real inputs through the whole loop: Home → play → win or lose → replay → shop → settings → Home. Take screenshots at the start, mid-run, the end screen, every menu and the shop, and look at them yourself. Record console errors, load time and how smooth it feels.

## 3. Score it
Give each area 1–10 with one line of evidence. Don't pad: a 4 is a 4.
- Bugs and crashes
- First 30 seconds (does a new player get it and want another go?)
- Game feel (hit feedback, screen shake, particles, sound, easing)
- Graphics and readability at phone size
- Menus and controls (Home menu, pause, 44 px touch targets, one tap to replay)
- Balance and difficulty curve
- Progression and unlocks (mostly earned by playing)
- Fizz items (arcade rules in CLAUDE.md)
- Performance and load time

Check that score, saves and Fizz go through `window.homebrew`, that the main menu is called Home, and that nothing breaks the arcade rules.

## 4. Fix
- Pick the 5–8 changes with the most player impact. Bugs and crashes always come first.
- Tell the creator the list in one short message, then build. Ask only about big creative calls (new mode, art style, renaming); decide everything else and say what you decided.
- Work in small steps and re-run the game after each one. Never rename or reuse a shipped Fizz item id. Don't break existing saves: version the save object and migrate it.

## 5. Verify and hand over
- Replay the full loop, re-take screenshots, and confirm there are no console errors. Run `hb size` (and `hb pack` for packs).
- Hand over:
  - what changed (a few plain bullets);
  - a one- or two-sentence "What's new" for players;
  - new Fizz items as a table (id, name, price, permanent or one-time);
  - before and after screenshots;
  - the 3 best ideas for the next pass.
- Offer to save a test build with the `ship` skill. Never send a build to review unless the creator asks for that exact build.
