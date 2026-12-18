# Homebrewt internal analytics plan

Implemented locally on December 16, 2026. The original design and budget follow the operating notes below.

See the [campaign dictionary, measurement guide and pricing scenarios](analytics-research.md) for the extended fields, web and app attribution limits, reporting definitions, primary sources and cost calculator. The forum now supports 17 campaign parameters and 33 report breakdowns. The admin calculator estimates Personal credit packs locally without connecting to billing.

## Local implementation and deployment

The admin panel now has an **Analytics** tab. Only administrators may read `GET /api/admin/analytics`. The tab loads on demand and supports UTC windows of 1, 7, 30 or 31 days, first or last non-direct attribution, breakdowns and CSV export. Monthly history shows up to 12 months through yesterday. The campaign generator uses the canonical homebrewt.com domain.

### Configuration

| Setting | Behavior |
| --- | --- |
| `HB_ANALYTICS` | Local development defaults to enabled. Set to `0` to stop new collection. On Netlify, set `1` only in the production context for Functions and Edge Functions. Leave preview environments unset. |
| `HB_ANALYTICS_EDGE_KEY` | Optional random server-only secret shared by the production Edge Function and collector. Configure both with the same value to count declared automated requests before cache. Never expose this through Vite or commit a value. |
| `HB_ANALYTICS_SHARD_LIMIT` | Maximum events per daily partition, default 256, range 1 to 512. There are 16 partitions. Default capacity is up to 4,096 accepted events per UTC day across visits, bot requests and failed password registrations. |
| `HOMEBREWT_ORIGIN` | Canonical origin for the collector and sign-in. Defaults to `https://homebrewt.com` for collection. |

The collector has a Netlify per-IP and domain rate limit of 60 requests per minute. Storage ceilings may cause partial data before the theoretical total. The dashboard flags full partitions. Requests, reads, scheduled work and compute can still consume credits. The dashboard reports stored event volume. Use Netlify's billing view for actual team credits. No billing settings are managed by this code.

### Admin visit profiles

Open [Visits](https://homebrewt.com/admin?tab=analytics) with an administrator account. The Visits panel requests `GET /api/admin/analytics/visits` with UTC dates and optional country, device and referrer filters. Pages contain 20 sessions. Expand a session for its profile, then expand individual pages in the ordered history. Histories load in groups of 50. The endpoint checks the admin role for every request and disables caching. Aggregate CSV exports and monthly totals exclude individual profiles.

Visitor profiles require fresh v3 opt-in. The browser reports its screen, locale, time zone, public route, elapsed time, sanitized external referrer and campaign tags. Netlify supplies the IP and approximate location. The collector reads the request user agent and, for signed-in visitors, verifies the forum session against the database before recording a username. It never saves the login token or accepts account names or IPs from browser payloads. Browsers can omit or reduce version and referrer information. Known crawler requests come from the authenticated edge observer and stay separate from human summaries. Legacy entries show "no detail recorded".

The first page supplies the session profile. Session end is the last reported activity. Duration includes time between views. Closing a tab or losing connectivity can prevent the final update. The date filter matches sessions with a page in the selected window and includes adjacent days for midnight crossings. Browser identity resets on opt-out or journey expiry. The original plan below predates v3 and its raw IP exclusion has been superseded by the expanded consent prompt.

### Data flow and limitations

- The footer opens Analytics privacy. Optional browser collection requires acceptance of the expanded disclosure. Declining clears the browser journey and consent cookies. DNT and Global Privacy Control suppress optional collection. Consent is remembered in local storage. The journey expires logically after 30 days and is replaced on the next eligible visit. The session timeout is 30 minutes. Staff, Following, search, and private pages are excluded. Thread and board paths enter profiles only after public access is confirmed. Aggregate statistics still group these paths.
- A visible page opens one record and updates it on hide, navigation, successful signup or the 60 second checkpoint. Elapsed time can exceed 60 seconds but the engagement metric stays capped at 60. Updates use the same event ID and consume additional requests. The collector accepts up to 8 KB. Source attribution is written to the first-party cookie before the summary so signup can finish even if the event is lost.
- `POST /api/analytics/collect` accepts sanitized visit data only from the browser. Netlify supplies country when available. Client-supplied tags and visitor IDs are estimates. They cannot create accounts or submit server-side registration events. Cross-device attribution and missing referrers cannot be recovered reliably.
- The forum stores one small `member_acquisition` record alongside each new account while enabled. An account without consent contributes to signup and method counts without a browser identifier or marketing source. Reports join saved users to these records, excluding demo seeds and existing members linking providers. The visitor hash is cleared on the next registration after 31 days. Source, method and return flags remain until account deletion. The foreign key cascades on account deletion. Opt-out stops future browser tracking. It does not erase historical aggregates.
- Conversion counts distinct tracked visitors whose 30-day journey began in the selected window and who registered so far. Signups count accounts created in the period, including unmatched accounts. Day 7 and day 30 measure authenticated forum activity on those UTC days. Monthly history uses completed days. Staff and direct API activity, blockers, clock skew and shared browsers can affect estimates.
- Declared crawlers, AI agents and social previews are counted separately. Review signals include failed password registrations on Netlify, signup bursts and rapid public posting. These are aggregate indicators for review. There are no automated sanctions. Identifiable visit data follows the raw analytics retention window.
- Production visit events use the separate `homebrewt-analytics` Blobs store. Stable event IDs select a bounded partition. Conditional writes retry conflicts. Netlify runs `analytics-daily` at 01:15 UTC to archive aggregate totals, compress closed days for reporting and prune raw and compressed records older than 30 days. Cleanup continues while collection is off. Local development uses ignored `data/analytics` files. Run local maintenance with `node --import tsx --input-type=module -e "import { maintain } from './server/lib/analytics-store.ts'; await maintain()"`.
- The forum still uses a shared SQLite snapshot in production. Analytics does not resolve pre-existing concurrent forum write risks. Verify production persistence, edge classification, scheduled runs and credit usage during rollout. A real deployment and environment settings are required for live collection.

### Verification

Run `npm test` and `npm run build`. With Chrome and playwright-core available, run `node --import tsx tests/visits-browser.ts`. Set `PLAYWRIGHT_CORE` to an absolute module directory if needed. Browser tests intercept all requests and exercise the production handlers against disposable local Blobs. The suite exercises the local Blobs emulator, consent signals, attribution, limits, expiration, administrator access, and simulated Google and Apple registration. To inspect locally, start `npm run dev`, visit a tagged public link as a guest, allow analytics, register a new member, then use a separate administrator session to view Analytics. Live provider login and CDN behavior require separate release verification.

## Decision

Build a private Analytics section in the existing admin panel. Use a same-origin collector, a separate Netlify Blobs store, and scheduled daily summaries. Keep collection and reporting under Homebrewt's control on the existing host. No external analytics service or tracking pixel is needed.

The three questions to answer are where visitors discover Homebrewt, which channels produce new members, and how much activity appears automated.

The production API loads a SQL.js SQLite snapshot and saves the whole file when dirty. See [the function wrapper](../netlify/functions/api.ts) and [database persistence](../server/lib/db.ts). Recording each visit there would increase write volume and the risk of concurrent writes replacing each other. Keep the event stream separate. Reconsider a dedicated PostgreSQL database if aggregation costs, query latency, or real-time reporting needs justify it.

## Delivery plan

### 1. Acquisition and registration

- In [the React router](../src/App.tsx), capture the first public landing page, external referrer hostname and approved campaign fields. Track subsequent public route changes without double counting the initial render. Exclude internal redirects, private pages, previews, staff tests and demo data.
- Prefer validated campaign tags, then external referrers, then direct or unknown. Group organic search, AI referrals, social, communities, video, paid, email, cross-promotion and other referrals. Keep the source domain available for drill-down. Provide a campaign link generator for links such as `https://homebrewt.com/?utm_source=reddit&utm_medium=organic_social&utm_campaign=gamedev_launch`.
- Where permitted, use a random first-party identifier with a proposed 30-day attribution window and 30-minute session timeout. Preserve first touch and last non-direct touch across return visits and authentication redirects. Avoid persistent identifiers when visitors decline. Show missing attribution separately.
- Record one signup per successfully persisted new member from [password registration](../server/routes/auth.ts) or [Google and Apple registration](../server/routes/social.ts). Exclude logins, account linking, canceled attempts and seeded accounts. Keep the sign-in method separate from the discovery channel. Use a stable pseudonymous deduplication key and reconcile totals against saved accounts. A successful Express response alone cannot prove the snapshot was saved.
- Add a dedicated administrator-only report using [admin routes](../server/routes/admin.ts) and [AdminPage](../src/pages/AdminPage.tsx). Show visitors, sessions, new members, conversion rates and unattributed signups by date, source, campaign and landing page. Toggle attribution models without adding their totals together. For conversion, divide distinct visitors who register within the window by eligible visitors in the same acquisition cohort. Flag incomplete cohorts.

### 2. Bot visibility

- Use browser events for visits, server events for account actions and selective pre-cache edge monitoring for automated requests. Anonymous HTML can be served from cache without reaching [the SSR handler](../server/lib/ssr.ts). Keep request counts separate from visitor counts.
- Use Netlify agent categories and existing crawler matching to distinguish search crawlers, AI crawlers, on-demand AI agents and social previews. A person clicking an AI referral is a separate acquisition event.
- Flag suspicious patterns such as signup bursts, repeated failures and unusually repetitive posting. Show reasons and confidence for manual review. A shared network, a user-agent string or missing JavaScript alone is insufficient evidence for a ban.

### 3. Engagement and reporting

Add first posts, first threads, first replies received, and 7-day and 30-day return rates by acquisition cohort. Provide daily, weekly and monthly summaries and sanitized CSV exports. Compare channels by participating members as well as signups.

## Storage, privacy and reliability

- Route a dedicated collection endpoint before the [catch-all API rewrite](../netlify.toml). Avoid loading the forum database on each event. Validate event types, limit payloads, batch when possible and reject client claims of successful registration.
- Use unique, retry-safe event keys partitioned by date in a separate store. Never append concurrent writes to a single shared file. Rebuild daily summaries idempotently, handle late events and expire raw records after successful aggregation. Keep registration available during analytics outages.
- Exclude email, passwords, tokens, private content, raw IPs, search terms and arbitrary query strings. If abuse analysis needs a network identifier, use a rotating keyed hash with short retention. Treat it as pseudonymous. Document collection, consent, opt-out and deletion behavior before launch.
- Proposed retention is 30 days for raw visits, 7 to 30 days for suspicious events under review, and longer for aggregate counts without personal identifiers. Verify the 30-day cohort reports before expiring data.

## Budget and maintenance

Target $0 to $10 per month in additional infrastructure spending. This is a planning allowance. It creates no subscription or guaranteed spending cap. No new software license is planned. Allow roughly 40 to 80 engineering hours for the full scope and 1 to 3 hours per month for routine maintenance. These estimates exclude unusual incidents, migrations and existing subscriptions.

On Netlify's credit-based Personal plan, 1,000 credits per month are shared across the team. Additional packs cost $5 per 500 credits. Two packs cost $10. If available credits run out with auto recharge disabled, team projects can pause until credits are added or the cycle resets. With auto recharge enabled, multiple purchases can occur. Check current settings and remaining credits before rollout.

For a sizing example, 100,000 extra requests use 20 request credits. At 1 GB and an assumed 200 ms per invocation, function compute adds about 56 credits. This excludes bandwidth, scheduled jobs, storage, edge monitoring and deployments. A successful production deploy uses 15 credits. Pageviews alone cannot predict the bill.

Before launch, baseline team usage and measure the additional requests, compute and bandwidth in a limited rollout. Monitor usage weekly. Cap event volume, sample routine traffic, bound aggregation work and provide a switch to stop optional collection before the forum is affected. Review attribution gaps, bot false positives, retention and costs monthly.

## Launch checks

- Test tagged links, untagged referrals, direct returns, cached pages and repeated route changes.
- Test new password, Google and Apple registrations, existing account linking, retries and failed persistence. Reconcile new accounts and dashboard totals.
- Test crawler requests, link previews, opt-out, restricted dashboard access, duplicate batches, cleanup and collector outages.
- Confirm the forum still works with collection disabled and record measured credit use before expanding coverage.

## References

Netlify documentation checked December 16, 2026. Recheck rates before deployment.

- [Credit consumption and plan allowances](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/)
- [Auto recharge and credit exhaustion](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/configure-auto-recharge/)
- [Blobs storage and write behavior](https://docs.netlify.com/build/data-and-storage/netlify-blobs/)
- [Agent categories](https://docs.netlify.com/build/user-agent-categories/)
- [Database pricing for a future migration](https://docs.netlify.com/build/data-and-storage/netlify-database/billing-and-usage/)
