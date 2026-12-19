-- ---------------------------------------------------------------------------
-- Durable storage for connected (external) websites.
-- ---------------------------------------------------------------------------
-- These records used to live only in a local JSON file
-- (.paynova-data/connected-websites.json). On Render / Vercel the container
-- filesystem is ephemeral, so every restart, redeploy or serverless cold start
-- wiped them — which is why a website worked right after being connected and
-- then produced "Unknown or unauthorized website." after some time.
--
-- This table is now the source of truth for the Payoza backend. It stores
-- secrets (webhook_secret, api_key_hash), so it is protected as follows:
--   * RLS is enabled with NO policies  -> default deny for anon/authenticated
--   * the Payoza backend uses the service_role, which bypasses RLS
--   * anon/authenticated GRANTs are revoked defensively (see api_grants.sql)
create table if not exists public.connected_websites (
  website_id text primary key,
  name text not null,
  domain text not null,
  description text not null default '',
  logo_url text,
  webhook_url text,
  plans_url text,
  webhook_secret text,
  webhook_secret_prefix text,
  default_service_name text not null default '',
  status text not null default 'active',
  require_api_key boolean not null default false,
  api_key_prefix text not null default '',
  api_key_hash text not null default '',
  created_by_uid uuid,
  created_at_utc timestamptz not null default now(),
  constraint connected_websites_status_check check (status in ('active', 'disabled'))
);

alter table public.connected_websites enable row level security;

revoke all on public.connected_websites from anon, authenticated;
grant all privileges on public.connected_websites to service_role;
