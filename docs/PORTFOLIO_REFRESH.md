# Matrix Events portfolio and experience refresh — 4 December 2026

## Scope
Based on Hostinger deployment branch commit bbc22766fc4a7167f5fdf085cca177b47f75e619. No changes to infrastructure, API, storage, authentication, existing media binaries or production services. Existing credentials and media are retained; this is not a live deployment.

## What changed
- Hero position: Extraordinary events. Peace of mind.
- Matrix commitment: clear commercial terms, proactive service, delivery accountability and responsible execution.
- Dealer, influencer, consumer and outreach enquiry options; activation service chapter.
- Searchable public register with 99 entries, including named editions, series and creative contributions. Original 53 records retained or qualified; 46 additional entries. Series overlap named editions and must not be counted as separate executed events.
- Two archive-supported photo stories use existing plant-launch and metallurgy images.
- Accessible share links, event-specific enquiry context and current-domain SEO metadata.
- Portfolio regression tests; no third-party dependencies.

## Editorial release gate
The source event register contains 145 historical records, including proposals, group heritage, unresolved identities and a restricted collection. This branch is a curated first implementation, not evidence of complete historical coverage. Before merge or deployment: validate event attribution, dates, exact media mapping, usage permissions, original images and film masters; reconcile remaining archive IDs. No proposal is to be published as delivered. Keep confidential material out of the public website. Do not claim the archive count is a total number of executed events.
Public entries with ambiguous dates omit the date. New activation entries describe the contribution, not unsupported end-to-end execution. Reconcile series with individual editions and retain records that still require evidence internally. Review the specific 2018 convention and Kalinganagar photo captions against original assets.

## Acceptance
Run npm test, npm run build, npm run build:vercel, then local/preview browser QA across phone, tablet and desktop. Test search/category combinations, no-result states, all CTA paths, event brief prefill, video playback, keyboard focus and sharing. Verify lead delivery with an agreed test identity in the approved test environment; do not send customer data. Verify production domain metadata, secure admin access, actual VPS deployed commit and rollback before release. No merge or deployment is part of this change.
