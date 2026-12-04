# Moving the Matrix Events website to Vercel, Supabase and Render

Branch: `vercel-supabase-render-migration`. The live ChatGPT Sites website is untouched until cutover is approved.

## Why the first Vercel deployment failed

`scripts/build.mjs` is a ChatGPT Sites build. It packs every file in `web/` into JavaScript modules for a Cloudflare Worker (`dist/server/index.js` plus `dist/server/media*.js`). It never creates a folder of web pages. Vercel's default for a project with no framework is to publish a folder named `public`, so after the build it found nothing to publish: `STATIC_BUILD_NO_OUT_DIR`. Pointing Vercel at `dist/` would not have helped either: it would have published raw Worker code, with no pages and no working forms.

## What changed

| Before (ChatGPT Sites) | Now (Vercel + Supabase, Render optional) |
| --- | --- |
| Pages packed inside a Cloudflare Worker | `web/` published as ordinary files (`scripts/build-static.mjs` copies it to `public/`) |
| API inside the Worker | Same API code (`worker/handler.mjs`, unchanged) in a Vercel Function (`api/handler.mjs`) |
| Leads stored in Cloudflare R2 (`BUCKET`) | Leads stored in Supabase Postgres, table `site_records`, locked with Row Level Security |
| Admin identity from a ChatGPT-only header | Supabase Auth email sign-in link; the server verifies the token before showing leads |
| Visitor IP from Cloudflare | Visitor IP from Vercel's / Render's own proxy headers |

Everything visitors see is the same files, byte for byte, except `admin.html`, which loads one extra script (`admin-auth.js`) for the sign-in form. All features carry over: enquiry, talent and newsletter forms with consent and duplicate protection, the hourly spam limit, newsletter withdrawal, the admin inbox with CSV download, videos, captions and SEO files.

`source-manifest.csv` records the files as imported from Version 20; `web/admin.html` now differs from it by that one script tag, and `web/admin-auth.js` is new.

The original ChatGPT Sites build still works (`npm run build`), so the live site can be republished from this branch if needed.

## Setup

### 1. Supabase

1. Pick the project to use (the organisation's free plan already has 2 active projects, the limit, so a new one needs the Pro plan or one project paused). The region should be Mumbai (`ap-south-1`).
2. Run `supabase/migrations/20261203000000_site_records.sql` (SQL editor, or `supabase db push`).
3. **Authentication → Users → Add user**: `matrix360consulting@gmail.com` (the administrator email in `worker/handler.mjs`). Choose "Send magic link" or set any password; sign-in uses email links.
4. **Authentication → Sign In / Providers**: turn off "Allow new users to sign up". The admin form never creates users.
5. **Authentication → URL Configuration**: Site URL = the production address. Redirect URLs: add `https://*-matrix360s-projects.vercel.app/admin.html` (previews), the production `…/admin.html`, and `http://localhost:10000/admin.html`.
6. **Project Settings → API Keys**: copy the publishable key and create a secret key for "vercel".

Supabase's built-in email sender is limited to a few emails an hour. That is enough for one administrator; set up custom SMTP (e.g. Resend or Brevo) under Authentication → SMTP before relying on it.

### 2. Vercel

Project settings come from `vercel.json` (build command, output directory, API rewrite, headers). In **Settings → Environment Variables**, for Preview and Production:

| Name | Value | Type |
| --- | --- | --- |
| `SUPABASE_URL` | `https://<ref>.supabase.co` | Plain |
| `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` | Plain |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` | **Sensitive** |

Redeploy after adding them. `https://<preview>/api/health` returns `{"ready":true}` once storage is connected.

Commercial websites need Vercel Pro or Enterprise. The Hobby plan is for personal, non-commercial use.

### 2b. Option: Hostinger VPS (Docker)

See `docs/HOSTINGER_VPS.md`. One container, behind the Traefik proxy that already serves n8n.

### 3. Option: Render

Not needed for Vercel. If the mentor wants the site or its backend on Render: New → Blueprint → this repository (reads `render.yaml`), then enter the same three Supabase variables. To keep the Vercel domain but run the API on Render, change the rewrite destination in `vercel.json` to `https://<render-app>.onrender.com/api/:path*` and set `PUBLIC_ORIGIN` on Render to the public site address.

## Moving existing leads

1. On the live site, open `/admin.html` and press **Download CSV**. Keep the file out of the repository; it holds personal data.
2. `node scripts/import-leads-csv.mjs Matrix_Events_Enquiries.csv` (dry run: counts only).
3. `SUPABASE_URL=… SUPABASE_SECRET_KEY=… node scripts/import-leads-csv.mjs Matrix_Events_Enquiries.csv --apply`
4. Delete the CSV.

References (ME-XXXXXXXX), types, statuses, dates and all form fields carry over. The export holds no newsletter withdrawal tokens, so links already shown to subscribers stop working. No newsletter emails have been sent automatically, so this affects at most the confirmation screens people already saw. Do the import last, just before cutover, so no late enquiries are missed.

## Cutover checklist

- [ ] Preview passes: every page, all videos, enquiry form, talent form, newsletter sign-up and withdrawal, admin sign-in, admin inbox, CSV download, mobile.
- [ ] Production domain chosen. Update `web/sitemap.xml`, `web/robots.txt` and the canonical/OG URLs in the HTML (they point to the chatgpt.site address).
- [ ] Leads exported and imported (above).
- [ ] Domain DNS pointed to Vercel; Supabase redirect URLs include it.
- [ ] Old ChatGPT Sites site kept read-only for a week, then retired.
- [ ] Privacy text reviewed: enquiries are now stored with Supabase (Mumbai region) and served via Vercel.
