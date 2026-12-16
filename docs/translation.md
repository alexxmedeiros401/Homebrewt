# Homebrewt.com Global Translation Setup

Homebrewt.com includes built-in 15-language instant translation:

- **Static UI & 12 Category Headings** (`shared/ui-i18n.ts`): Translated immediately in the browser at `$0` runtime cost across English, Spanish, Portuguese, Chinese (Simplified), Japanese, Korean, French, German, Russian, Arabic (with automatic RTL layout), Hindi, Indonesian, Turkish, Vietnamese, and Polish.
- **Dynamic Posts, Thread Titles, Polls & 122 Boards** (`server/lib/translate.ts`, `/api/translate/batch`): Powered by **Gemini 3.1 Flash-Lite** with persistent SQLite / Netlify Blobs caching (`content_translations`).

## Environment Variables

Set this environment variable in Netlify (or locally in your shell):

| Variable | Required | Default | Notes |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for live post/board translation) | — | Standard Gemini API key from [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Never prefix with `VITE_`. |
| `GEMINI_TRANSLATE_MODEL` | No | `gemini-3.1-flash-lite` | Override model if needed. |

## How Caching & Protection Work

1. **Pay once per `(entity, language, content_hash)`:** Translations are stored permanently in `content_translations`. If an author edits a post, its SHA-256 content hash changes and triggers a fresh translation automatically.
2. **Code-block protection:** Fenced code blocks (` ```...``` `) are extracted into placeholders before calling Gemini and restored verbatim afterward so GDScript, C#, Rust, WGSL, and shader snippets are never altered.
3. **Authorization & anti-abuse:**
   - `/api/translate/batch` never accepts arbitrary user-supplied strings — every item is loaded from SQLite or `shared/forum-map.ts` after checking forum read permissions (`hasRoleAccess`) and marketplace visibility.
   - Concurrent readers requesting the same uncached post coalesce into a single Gemini API call.
   - Uncached API calls are rate-limited per IP (90 uncached items / 90k chars per 10 minutes); cached reads are unlimited.

## UX Modes

- **Auto-Translate (Global Instant Mode):** Default when a visitor selects a non-English language via the header Globe switcher. Threads, titles, boards, and replies batch-translate automatically in one request per view, with one-click **Show original** toggles.
- **Click-to-Translate (Twitter/X Mode):** Toggle **Auto-translate** off in the Language dialog (or browse in English and view a post written in another language) to reveal per-post **Translate post** buttons on demand.
