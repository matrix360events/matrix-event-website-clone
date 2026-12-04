-- Matrix Events website storage.
-- Replaces the Cloudflare R2 bucket used on ChatGPT Sites. The website API stores:
--   leads/<uuid>    one JSON record per enquiry, talent request or newsletter subscription
--   limits/<hash>   hourly per-visitor submission counters (no raw IP addresses)
-- Only the server (Vercel/Render, using the secret key) may read or write. Browsers never access this table.

create table if not exists public.site_records (
  key        text primary key check (length(key) between 1 and 200),
  value      text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.site_records is 'Matrix Events website records (enquiries, newsletter preferences, rate-limit counters). Server access only.';

-- Row Level Security on, with no policies: the publishable/anon key and signed-in users get nothing.
alter table public.site_records enable row level security;
alter table public.site_records force row level security;
revoke all on table public.site_records from anon, authenticated;

create index if not exists site_records_created_at_idx on public.site_records (created_at desc);

-- Readable view of enquiries for the Supabase dashboard (Table editor / SQL editor).
-- security_invoker makes the view obey the table's permissions, so it is not a way around RLS.
create or replace view public.lead_records with (security_invoker = true) as
select
  (value::jsonb ->> 'reference')                 as reference,
  (value::jsonb ->> 'kind')                      as kind,
  (value::jsonb ->> 'status')                    as status,
  (value::jsonb ->> 'createdAt')::timestamptz    as submitted_at,
  coalesce(value::jsonb -> 'values' ->> 'name', value::jsonb -> 'values' ->> 'Contact name') as name,
  (value::jsonb -> 'values' ->> 'email')         as email,
  coalesce(value::jsonb -> 'values' ->> 'phone', value::jsonb -> 'values' ->> 'Phone') as phone,
  (value::jsonb ->> 'summary')                   as summary,
  (value::jsonb ->> 'page')                      as page,
  value::jsonb                                   as record,
  key
from public.site_records
where key like 'leads/%';

revoke all on table public.lead_records from anon, authenticated;

-- Housekeeping: rate-limit counters are only needed for the current hour.
-- Run manually or schedule with pg_cron:  select public.purge_old_rate_limits();
create or replace function public.purge_old_rate_limits() returns integer
language sql security invoker set search_path = '' as $$
  with deleted as (
    delete from public.site_records
    where key like 'limits/%' and updated_at < now() - interval '2 hours'
    returning 1
  )
  select count(*)::integer from deleted;
$$;

revoke all on function public.purge_old_rate_limits() from public, anon, authenticated;
