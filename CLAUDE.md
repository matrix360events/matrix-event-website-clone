# Matrix Events website: rules for Claude Code

This is the Matrix Events company website (agency site). It is not the eventsisus platform or the Matrix360 consulting site.

## How it is built

- `web/`: the website itself: plain HTML, CSS, JavaScript, images, fonts, captions and videos. No framework, no build step beyond copying.
- `worker/handler.mjs`: the API behind the enquiry, talent and newsletter forms, the newsletter withdrawal page and the admin lead inbox. This is the ChatGPT-built Version 20 code. **Keep it unchanged** unless a change is truly required, and then keep the change small and add a test.
- `platform/gateway.mjs` and `platform/supabase-bucket.mjs`: run that API on Vercel and Render with Supabase storage and Supabase Auth.
- `api/handler.mjs`: the Vercel Function (all `/api/*` routes, via the rewrite in `vercel.json`).
- `server/node-server.mjs` with `render.yaml`: the same site on Render.
- `deploy/hostinger/`: Docker image and Compose project for the Hostinger VPS, behind the Traefik proxy n8n already uses. Never change or restart the n8n project. See `docs/HOSTINGER_VPS.md`.
- `supabase/migrations/`: database schema. Apply new migrations; never edit applied ones.
- `scripts/build.mjs`, `scripts/dev.mjs`, `.openai/`: the original ChatGPT Sites build and preview. Leave them working until the old site is retired.

## Rules

- Work on a branch and open a pull request. Never push to `main` directly. Check the Vercel preview before merging.
- Run `npm test` before every commit. All tests must pass.
- Never commit secrets, `.env` files, customer data, lead exports (CSV) or private documents. Keys go in Vercel/Render environment settings, or in `app.env` on the VPS (chmod 600), only. `SUPABASE_SECRET_KEY` must never appear in `web/` or anything sent to a browser.
- The repository is private. Keep it private.
- Do not rewrite working pages for style alone. Content and design changes to `web/` should be asked for.
- Forms must keep working: any change near `/api/leads`, `/api/unsubscribe` or `/api/admin` needs a test in `tests/`.
- The administrator email is set in `worker/handler.mjs` (`owner`). Changing who can read leads is a deliberate decision, not a refactor.

## Commands

- `npm test`: all tests (no network or keys needed).
- `npm start`: full site and API locally on port 10000 (set Supabase variables in your shell for real storage).
- `npm run dev -- --port 4173`: original preview with local-file storage.
- `npm run build:vercel`: what Vercel runs (copies `web/` to `public/`).
- `bash deploy/hostinger/preflight.sh` (on the VPS): read-only checks before a Hostinger deployment.
- `npm run import:leads -- <export.csv>`: dry-run import of the old lead inbox export; add `--apply` to write.
