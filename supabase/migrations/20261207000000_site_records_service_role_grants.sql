-- Explicit backend permissions on public.site_records.
--
-- The website API (Vercel Function, Render or VPS container) uses the Supabase secret key, which acts as the
-- service_role database role, and reaches this table through Supabase's REST API (PostgREST):
--   get(key) and list(prefix)                  -> SELECT
--   put(key, value): upsert on the primary key -> INSERT, plus UPDATE for an existing key
--                    (insert ... on conflict (key) do update), plus SELECT on the conflict column
-- The API never deletes rows, so DELETE is deliberately not granted here.
--
-- On a standard Supabase project service_role already receives these through the project's default
-- privileges. This states the requirement in the schema history so it does not depend on those defaults.
-- Granting a privilege that is already held changes nothing, so this is safe to apply either way.
--
-- Depends on 20261203000000_site_records.sql (creates the table). This migration does not revoke anything.

grant select, insert, update on table public.site_records to service_role;
