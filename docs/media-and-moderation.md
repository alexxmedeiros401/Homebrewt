# Homebrewt media and registration

## Before releasing the forum

1. Check the [Resend domain](https://resend.com/domains/983ca96a-b5a1-479b-a4e1-619087c7954c) for verified sending on `homebrewt.com`. Compare the public records with [the DNS file](homebrewt-resend.txt). The MX and SPF belong under `send`. Keep the root domain's existing mail and website records intact.
2. The production Netlify function needs `HB_RESEND_KEY` with sending permission for this domain, the managed widget's `HB_TURNSTILE_KEY` and `HB_TURNSTILE_SECRET`, and `HB_MEDIA_ORIGIN` and `HB_MEDIA_SECRET` for the Worker. Keep all secrets server-side. Deploy the forum separately from the Worker.
3. After release, check the signup form on `https://homebrewt.com`. Request a code using a test mailbox you control and confirm delivery from `verify@homebrewt.com`. Verify that existing users can still sign in. The automated tests simulate Turnstile and Resend.
4. Check a thread upload, seek in the player on a phone, and verify that a guest cannot view a restricted board's attachment.

## Storage

The `homebrewt-media` Worker has a binding named `MEDIA` to its own private R2 bucket. Run `wrangler deploy --config media-worker/wrangler.jsonc --keep-vars` from the repository root for Worker code changes. Keep the Worker secret `MEDIA_SECRET` in sync with `HB_MEDIA_SECRET`. Changing the signing secret invalidates outstanding upload and download links.

The browser uploads 8 MiB parts through the Worker using signed permissions valid for one hour. Reading a file requires a forum permission check that issues a 15-minute link. Treat these links as credentials. Profile pictures and public files explicitly copied under `legacy/` are public. For legacy redirects, include only verified public filenames in `HB_R2_LEGACY`, separated by commas. Preserve the original Netlify files for rollback.

Upload limits live in [shared/media.ts](../shared/media.ts). The rolling 24-hour budget includes reservations and generated posters. The bucket lifecycle rule aborts incomplete multipart uploads after one day. Completed uploads left out of a post still occupy storage. Check both published media and the moderation queue before considering cleanup.

## Moderation

New members need both 24 hours of membership and three posts to leave the introductory limits. Review their link submissions in Admin. Approving publishes the submission under the original author's account, subject to current board access. Rejecting removes the queued submission. Starting conversations and adding profile links are restricted during this period.

## Testing

Run `npm run build` and `npm test`. For touch and playback checks, set `PLAYWRIGHT_CORE` to an installed playwright-core package with Chrome available and run `node --import tsx tests/mobile-media.ts`. By default the forum database, storage and users are disposable local fixtures. Setting `HB_LIVE_R2=1` with the media origin and secret also exercises the actual Worker, creates temporary private objects and removes the test files.
