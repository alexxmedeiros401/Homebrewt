# Homebrewt and Homebrew Arcade measurement guide

Research and implementation review, December 16, 2026. Homebrewt is the forum. Homebrew Arcade has a separate acquisition system for the website and apps. Keep their data and administrator permissions separate. Compare campaign labels across properties without sharing browser IDs, auth tokens or user profiles.

## What to use for a marketing decision

1. Rank sources by saved new accounts and by the number of those members who post. Check the first-touch and last non-direct views independently. Never add the two together.
2. Group by **Source / medium / campaign** to avoid crediting two channels with the same campaign name. Then compare creative, placement and variant labels. Give each creative a distinct label across campaigns if you want to compare it unambiguously.
3. Check tracked visitors, form opens, submissions, posted, started thread, replies received and return rates. If signups rise but participation does not, inspect incentives and automation before increasing spend.
4. Check the number of unattributed signups, the size of the cohort, the collection ceiling and the observation window. Ten signups from twenty visitors and one from two have identical point estimates and very different uncertainty.
5. Compare like periods. For a campaign that started yesterday, day 7 and day 30 are still unknown. Use completed cohorts in monthly history. For budget decisions, compare cost per participating member alongside cost per signup. Only use actual campaign spend. No ad account has been connected.

## Campaign dictionary implemented in Homebrewt

The campaign generator, parser and dashboard share [one field list](../shared/analytics.ts). The first three are required to generate a link. Incoming links can omit fields. Use short stable lowercase labels. Avoid customer IDs, emails, invite secrets or names of individuals. The generator uses up to 48 characters for the three core fields and 28 for optional fields. Use letters, digits, hyphens or underscores. Domain names also work for source. Duplicate keys are ignored case-insensitively. Values that fail validation are omitted.

| Parameter | Example | Decision it supports |
| --- | --- | --- |
| `utm_source` | reddit | Which publisher brought the visitor? |
| `utm_medium` | organic_social | Was the distribution paid, organic, email, partner or another method? |
| `utm_campaign` | winter_launch | Which initiative performed best? |
| `utm_id` | winter_01 | Can we join to a spend sheet after a campaign rename? |
| `utm_content` | devlog_02 | Which post or creative drove registrations? |
| `utm_term` | game_tools | Which planned keyword group worked? Never insert a visitor's search terms. |
| `utm_source_platform` | google_ads | Which buying or publishing tool ran it? |
| `utm_creative_format` | vertical_video | Did short video, images or text do better? |
| `utm_marketing_tactic` | prospecting | Was this acquisition or re-engagement? |
| `hb_adgroup` | godot_devs | Which ad group or contextual audience? |
| `hb_ad` | ad_17 | Which specific ad? |
| `hb_placement` | pinned_comment | Where did the link appear? |
| `hb_network` | search | Which ad network or inventory? |
| `hb_match` | exact | Which keyword match strategy? |
| `hb_partner` | indie_weekly | Which partner publication or community? |
| `hb_variant` | hero_b | Which experiment arm? This does not perform random assignment. |
| `hb_cta` | join_forum | Which call to action? |

The first nine follow [Google's manual tagging vocabulary](https://support.google.com/analytics/answer/11242870?hl=en). The final eight are local extensions. No Google Analytics library is needed. For paid campaigns, map supported [ValueTrack fields](https://support.google.com/google-ads/answer/6305348?hl=en) to these slots, for example campaignid to utm_id, adgroupid to hb_adgroup, creative to hb_ad and matchtype to hb_match. Test actual expanded destinations before buying traffic. Literal braces, unsupported macros, labels with spaces and arbitrary publisher URLs will not become valid dimensions.

### Campaign examples

Use a different placement or creative value for each post. Never add acquisition tags to internal forum navigation. Doing so can overwrite last touch.

- Community referral [Reddit devlog](https://homebrewt.com/guides?utm_source=reddit&utm_medium=organic_social&utm_campaign=winter_launch&utm_content=devlog_02&hb_placement=pinned_comment&hb_variant=hero_b).
- Cross-promotion [Arcade to the forum](https://homebrewt.com/?utm_source=homebrew_arcade&utm_medium=cross_promo&utm_campaign=winter_launch&hb_cta=join_forum).
- Cross-promotion [Forum to Arcade](https://thehomebrewarcade.com/download?utm_source=homebrewt&utm_medium=cross_promo&utm_campaign=winter_launch).
- Newsletter [Weekly roundup](https://homebrewt.com/tools?utm_source=indie_weekly&utm_medium=email&utm_campaign=winter_launch&utm_content=tool_roundup).

The separate Arcade implementation reviewed on its internal-analytics branch accepts source, medium and campaign. For shared naming use up to 32, 20 and 40 characters respectively, start with a letter, and avoid runs of seven digits. Keep a short creative suffix in the campaign name on Arcade when a placement needs its own store campaign. Additional Homebrewt fields do not automatically propagate through stores.

### Precedence and click identifiers

Use an explicit source first. Otherwise prefer a recognized ad marker, then the external referrer host, then a weaker social hint or direct/unknown. Explicit medium wins over an inferred paid medium. If multiple markers are present only one hint survives, in parser order. A marker is a hint about a link, never proof that an ad was billed, a unique person visited, or a sale occurred.

| Observed key | How Homebrewt treats it | Documentation |
| --- | --- | --- |
| gclid, gbraid, wbraid | Google ad hint, including Google app/web measurement links | [Google Ads](https://support.google.com/google-ads/answer/6305348?hl=en) and [iOS measurement](https://support.google.com/analytics/answer/11367152?hl=en) |
| msclkid | Microsoft or Bing ad hint | [Microsoft auto-tagging](https://learn.microsoft.com/en-us/advertising/campaign-management-service/accountproperty) |
| ttclid | TikTok ad hint | [TikTok Ads](https://ads.tiktok.com/resources/help/article/tiktok-click-id?lang=en) |
| rdt_cid | Reddit ad hint | [Reddit Ads](https://business.reddithelp.com/s/article/Generate-a-Test-Ad-URL-link) |
| twclid | X ad hint | [X website conversions](https://help.x.com/en/business-and-advertising/conversion-tracking-for-websites) |
| li_fat_id | LinkedIn ad hint | [LinkedIn Marketing Solutions](https://www.linkedin.com/help/lms/answer/a476761) |
| fbclid | Meta hint only. Use a paid medium to count paid Facebook or Instagram. | [Siteimprove on organic and paid Facebook links](https://help.siteimprove.com/support/solutions/articles/80000724294-how-to-identify-paid-vs-organic-facebook-traffic) |

Only the key name enters the analytics record. Raw query strings, click token values, mail recipient codes, social share IDs, login state and URL fragments do not. The original URL may still reach ordinary hosting logs. Do not put secrets in a marketing URL. Cross-site [referrer policies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Referrer-Policy) often expose only an origin or nothing. Domain alone cannot recover the referring post, AI prompt or keyword.

## What the forum dashboard measures

The 33 breakdowns consist of the 17 fields above plus channel, source/medium/campaign combination, evidence type, referring domain, click marker, landing page, country, device, browser family, operating system, primary language, viewport class, navigation type, UTC receipt hour, weekday and time to signup. Browser families and operating systems are estimates because of [user-agent reduction](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/User-agent_reduction). Language is the browser preference, not nationality. The viewport uses broad width classes. Country comes from hosting metadata. No street address or precise location is requested.

- **Visitors and attribution.** A new random browser journey lasts up to 30 days. A 30-minute idle gap starts a new session. A direct return preserves the last non-direct touch. Acquisition rows group a visitor's activity by the selected model. When a visitor signs up the recorded marketing touch on the account wins. Page activity counts individual views separately. Device, receipt hour and browser are based on the first or last observed event within the report window. They can differ from the original landing visit.
- **Funnel.** Compare visitors, views lasting at least ten seconds, visitors who opened the join form, submission attempts, server-confirmed new accounts and time to signup. Page stats count views containing each action. The acquisition table deduplicates these steps by visitor. Social-provider buttons can start a login as well as a signup. Only the backend counts created accounts. Some users will bypass a step. A time-to-signup group is an outcome, so its own conversion percentage is not a measure of acquisition quality.
- **Member quality.** Posted, started thread, received a reply, reacted, uploaded media and voted count unique members with at least one corresponding action in public forum content. These are current facts for accounts created in the selected period, not event totals. Content removal can change them. No message text, reaction target or vote choice enters the report. Return flags measure a qualifying authenticated forum request on the exact seventh or thirtieth UTC day after signup. The live period can include a partial day. Monthly history excludes incomplete days.
- **Page activity.** With consent, a public page opens one record and updates it on route exit, hide, successful signup or the 60 second checkpoint. It includes elapsed visible time, a 10-second threshold, a 75% scroll threshold after scrolling, click counts, external link counts, registration actions and error flags. Counts saturate at 100 clicks per view. The visible engagement metric is capped at 60 seconds. Visit duration uses the last observed activity. [Visibility change](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/sendBeacon) is useful on mobile, though crashes, interception and forced closes can still lose events.
- **Speed.** Browser [navigation timing](https://developer.mozilla.org/en-US/docs/Web/API/PerformanceNavigationTiming) and [paint timing](https://developer.mozilla.org/en-US/docs/Web/API/PerformancePaintTiming) provide initial document time to first byte and first contentful paint. The dashboard reports the nearest-rank 75th percentile of recorded samples in milliseconds. A client-side route does not get a new document timing. Treat small samples cautiously. Full LCP, INP and CLS require separate measurement. [Netlify Real User Monitoring](https://docs.netlify.com/manage/monitoring/real-user-monitoring/) offers seven days on Personal but injects another script. It was left off.
- **Data quality.** Up to 100 distinct labels per dimension and 200 distinct page groups are retained in a report before overflow grouping. This is a cardinality limit, not a statistical sample. The first 100 encountered need not be the largest. A full event partition causes some events to be dropped. Use the warnings, missing-source count and deployment history when interpreting a change. Export CSV before raw detail ages out if historical breakdowns are needed. Protect those exports and set a deletion date.

## Automation and search

Keep these three reports separate.

1. A browser arriving from an AI site is a referral. A declared search or AI agent fetching a link can be a preview, retrieval or indexing operation. The collector classifies category and known client name. [Netlify's categories](https://docs.netlify.com/build/user-agent-categories/) and [OpenAI's crawler descriptions](https://developers.openai.com/api/docs/bots) explain the distinctions. A name alone is unverified. [Google's verification guidance](https://developers.google.com/crawling/docs/crawlers-fetchers/verify-google-requests) explains why. No IP lookups were added.
2. Five failed password registrations in a minute, five account creations in a minute, five posts by a new member in a minute or 20 pageviews in a session-minute are review signals. They can be legitimate spikes. Review clusters and moderation reports before intervening. Missing JavaScript, a shared network or an unknown source alone do not prove abuse.
3. Search impressions, average position, CTR and queries are upstream metrics. The [Search Console API](https://developers.google.com/webmaster-tools/pricing) is free within quotas. If already verified, compare an aggregate export by day and page with forum data. [Rows and rare queries are limited](https://developers.google.com/webmaster-tools/v1/how-tos/all-your-data). Do not claim a keyword caused an individual signup. No external account was connected.

## Arcade across web, Android and iOS

Track the stages separately. A store click, first app launch, reinstall, confirmed account, first game start, completed match, day 1/7/30 return, purchase and refund have different denominators. Keep acquisition platform, registration platform and gameplay platform distinct. For revenue comparisons use validated transactions, refunds and actual paid media cost in a single currency. A revenue-to-spend ratio is undefined if spend is unknown or zero.

| Path | Evidence available | Reporting boundary |
| --- | --- | --- |
| Web to web | UTM fields and available referrer after consent | In-app browsers and new devices can split visits |
| Already installed | [Android App Links](https://developer.android.com/training/app-links) and [Apple Universal Links](https://developer.apple.com/documentation/xcode/allowing-apps-and-websites-to-link-to-your-content) can carry a public campaign directly into the app | An open alone does not prove a new install |
| Google Play install | Use a URL-encoded referrer holding approved tags. The [Play API](https://developer.android.com/google/play/installreferrer) can provide referral and timing information. [Read once after installation](https://developer.android.com/google/play/installreferrer/library) within its 90-day availability, subject to consent | Arcade's reviewed code reads the campaign string. Non-Play installs, missing native support and timeouts may remain unattributed |
| Apple App Store install | Use the App Store Connect provider token pt, campaign token ct and media type mt. [Campaign tokens](https://developer.apple.com/help/glossary/campaign-token/) allow up to 40 characters. [Campaign links](https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links/) use a 24-hour first-download attribution window and minimum reporting thresholds | Compare aggregate results. Apple reports a metric only after at least five qualifying events in the range. A campaign may take over a day to appear. A hidden metric is unknown. No reliable individual deferred signup match is implied |
| Apple paid advertising | [AdAttributionKit](https://developer.apple.com/documentation/adattributionkit) supports privacy-preserving ad measurement | Requires participating ad infrastructure. Outside this implementation. Do not stitch installs with fingerprints |

App Store analytics is [included with developer membership](https://developer.apple.com/app-store/get-started/). Store data stays separate unless exported. Verify consent, app disclosures and device behavior before release using [Apple privacy guidance](https://developer.apple.com/support/user-privacy-and-data-use/) and [Google Play Data safety](https://support.google.com/googleplay/android-developer/answer/10787469). Recheck each platform's requirements for the exact data use. No advertising SDK, cross-app identifier, session replay, keystroke capture or raw form contents are needed.

## Cost controls and examples

**The incremental software license is $0.** This review did not activate billing, increase a quota or deploy collection. Additional hosting cost depends on unused capacity. A richer event can take longer to store even when it uses the same request. Check actual usage before release and after a limited rollout. Engineering and existing subscription costs are excluded.

### Homebrewt on Netlify

The admin calculator uses [Netlify credit rates](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/) and [1 GB function memory](https://docs.netlify.com/build/functions/usage-and-billing/). It has no access to payment settings. Enter monthly collector requests, average billed milliseconds, incremental bandwidth, other compute, extra successful production deploys and expected spare team credits.

```text
credits = requests * 2 / 10000 + requests * milliseconds * 10 / 3600000
        + 20 * additional_GB + 10 * other_GB_hours + 15 * extra_production_deploys
Personal packs needed = ceil(max(0, credits - spare_team_credits) / 500)
```

| Scenario, excluding ancillary usage | Credits | Extra if 100 spare credits | Extra if zero spare credits |
| --- | ---: | ---: | ---: |
| 10,000 requests at 200 ms | 7.6 | $0 | $5 |
| 100,000 requests at 200 ms | 75.6 | $0 | $5 |
| 100,000 requests at 500 ms | 158.9 | $5 | $5 |
| 1,000,000 requests at 200 ms | 755.6 | $10 | $10 |

The million-request row is a stress scenario. The default storage ceiling is much lower, up to 4,096 events per day, or 122,880 over a 30-day month. Duplicate and dropped requests still consume resources. Count bot forwarding, the daily job, administrator reads, transfers, extra deployments and retry overhead separately. The estimate excludes any unconfirmed storage fees. Netlify [describes Blobs as optimized for infrequent writes](https://docs.netlify.com/build/data-and-storage/netlify-blobs/). Measure conditional-write retries and latency before raising that ceiling. Neither the storage ceiling nor a per-IP rate limit is a dollar cap.

Personal includes 1,000 shared credits. [Additional packs](https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/configure-auto-recharge/) cost $5 for 500 credits. The table shows purchases needed to continue service. With recharge disabled a depleted team can pause instead. Existing purchased credit balances reduce the requirement. Keep recharge off for a strict no-automatic-spend policy. If available headroom is unknown, leave production collection off. If usage rises, disable optional edge forwarding first, then pause collection rather than allowing other sites to run out.

### Arcade capacity checks

- [Cloudflare Workers](https://developers.cloudflare.com/workers/platform/pricing/) Free allows 100,000 daily requests with 10 ms CPU per invocation. Daily peaks matter. Paid starts at $5/month and includes 10 million monthly requests and 30 million CPU milliseconds. Additional requests are $0.30 per million and CPU is $0.02 per million milliseconds. At 15 million requests averaging 7 CPU ms, the illustrative Workers bill is $8 before database and other products. If already paid, only the $3 overage is incremental assuming no competing usage.
- [Supabase Pro billing](https://supabase.com/docs/guides/platform/billing-on-supabase) includes 8 GB database disk per project and 250 GB uncached outbound transfer per organization. Published overage rates are $0.125 per GB of database disk and $0.09 per GB of uncached egress. [Cached egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress) is metered separately. For example, 4 GB of extra provisioned disk for a full month plus 10 GB excess uncached egress is $1.40 before compute, auth and other meters, where overages are enabled. A new project or larger compute tier can add separate charges. [Current pricing](https://supabase.com/pricing).
- The live headroom of these accounts was not measured in this review. Do not infer $0 from monthly visits alone. Measure requests per session, CPU, database size including indexes, transfer, auth usage and retention on representative traffic. No separate analytics database, paid attribution platform or plan upgrade is required for the local implementations.
