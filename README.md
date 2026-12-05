# Matrix Events website

Company/agency website imported from recovered production Version 20. This is not the eventsisus platform or Matrix360 marketing platform.

## Layout

- `web/`: current HTML, CSS, JavaScript, images, fonts, captions and videos.
- `worker/handler.mjs`: lead storage and administration API.
- `scripts/build.mjs`: embeds web assets in a Cloudflare Worker, splitting video modules.
- `scripts/dev.mjs`: local preview with local-only records in ignored `.preview-records/`.
- `tests/api.test.mjs`: synthetic, in-memory backend tests.
- `.openai/hosting.json`: existing Sites identity, R2 binding `BUCKET`, D1 null. No credentials.

## Local development

Use a modern Node.js runtime. The recovered package has no third-party dependencies and does not pin a Node version.

```sh
npm test
npm run dev -- --port 4173
```

For a separately authorized local build:

```sh
npm run build
```

Output is `dist/server/index.js` with relative media modules. Generated `dist/` is deliberately ignored. Do not configure this repository as a static `dist/` site: the recovered archive's old static files are stale and are excluded here.

## Runtime and deployment boundaries

Production requires a Sites-provisioned Cloudflare Worker, R2 `BUCKET`, and trusted hosting-injected authentication headers. The administrator email is hard-coded in `worker/handler.mjs`; a new GitHub collaborator does not automatically gain application-admin access. Do not run this admin API publicly on a host that accepts untrusted identity headers.

GitHub import does not deploy or change the live website. No Actions workflow, Pages configuration, deployment secret or automatic deployment integration is supplied. Publication requires a separate authorized process using the existing Sites project. Never add credentials, customer records or private source documents to Git.

## Provenance and rights

See `SOURCE_PROVENANCE.md` and `source-manifest.csv`. This is a sanitized source snapshot with fresh Git history; it is not the original production Git commit. Private original history remains in the existing recovery repository. Media and fonts are included for company maintenance; no open-source or redistribution license is granted by this import. Keep repository private unless the owner expressly approves public disclosure.

## Vercel, Supabase and Render (migration branch)

This branch adds hosting on Vercel with Supabase storage and sign-in, plus an optional Render setup, without changing the website pages or the API logic. See `docs/MIGRATION.md` for what changed, setup steps and the cutover checklist, and `CLAUDE.md` for working rules. The ChatGPT Sites build above still works until the old site is retired.

Deployment configured for Vercel using the build:vercel script.
