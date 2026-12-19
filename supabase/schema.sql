-- ============================================================================
-- Payoza — Supabase (PostgreSQL) schema, RLS policies and RPC functions.
-- This file replaces the former Firebase/Firestore backend entirely.
--
-- HOW TO APPLY:
--   1. Open your Supabase project → SQL Editor.
--   2. Paste the entire contents of this file and click "Run".
--   3. Provide the env variables (see .env.example) and start the app.
--
-- Design notes:
--   * All money values are stored as integer USD minor units (cents) in
--     BIGINT columns — never floats — to avoid rounding drift.
--   * Client reads use Row Level Security (RLS) on the tables below.
--   * Every mutation goes through a SECURITY DEFINER RPC function that
--     enforces authorization and performs the atomic multi-table write that
--     Firestore previously handled with runTransaction().
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Extensions
-- ---------------------------------------------------------------------------
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Helper functions
-- ---------------------------------------------------------------------------
create or replace function public.current_email()
returns text
language sql
stable
as $$
  select coalesce(nullif(lower(auth.jwt() ->> 'email'), ''), '');
$$;

-- Public sign-ups are NOT email-verified, so an email address must never grant
-- administrator privileges. This stub always returns false; admin rights come
-- solely from public.users.role = 'admin' or a row in public.admins.
create or replace function public.is_bootstrapped_admin()
returns boolean
language sql
stable
as $$
  select false;
$$;

create or replace function public.is_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return false;
  end if;
  if exists (
    select 1 from public.users u where u.uid = auth.uid() and u.role = 'admin'
  ) then
    return true;
  end if;
  return exists (select 1 from public.admins a where a.uid = auth.uid());
end;
$$;

-- Generate a readable, collision-resistant id with a prefix (mirrors the
-- frontend generateUniqueId() helper).
create or replace function public.gen_id(p_prefix text)
returns text
language sql
volatile
as $$
  select p_prefix || '_' ||
         (extract(epoch from clock_timestamp()) * 1000)::bigint::text || '_' ||
         substr(replace(gen_random_uuid()::text, '-', ''), 1, 16);
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  uid uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default 'Payoza Customer',
  role text not null default 'customer' check (role in ('customer', 'admin')),
  admin_tier text not null default 'none'
    check (admin_tier in ('none', 'super_admin', 'finance_admin', 'support_admin', 'read_only_admin')),
  account_status text not null default 'active' check (account_status in ('active', 'suspended')),
  email_verified boolean not null default false,
  two_factor_enabled boolean not null default false,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'bn')),
  preferred_theme text not null default 'light' check (preferred_theme in ('light', 'dark')),
  timezone text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_private_info (
  uid uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  phone text not null default '',
  avatar_url text,
  terms_accepted_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.wallets (
  wallet_id uuid primary key,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  currency text not null default 'USD',
  available_balance_minor bigint not null default 0,
  total_added_minor bigint not null default 0,
  total_spent_minor bigint not null default 0,
  status text not null default 'active' check (status in ('active', 'suspended', 'restricted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wallet_ledger (
  ledger_id text primary key,
  wallet_id uuid not null,
  user_id uuid not null,
  transaction_id text not null,
  entry_type text not null check (entry_type in ('credit', 'debit', 'reversal')),
  credit_minor bigint not null default 0,
  debit_minor bigint not null default 0,
  currency text not null default 'USD',
  balance_after_minor bigint not null default 0,
  reference_type text not null check (reference_type in ('topup', 'payment', 'refund', 'adjustment')),
  reference_id text not null default '',
  description text not null default '',
  actor_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists wallet_ledger_user_created_idx
  on public.wallet_ledger (user_id, created_at desc);

create table if not exists public.top_up_requests (
  request_id text primary key,
  user_id uuid not null,
  wallet_id uuid not null,
  amount_minor bigint not null,
  currency text not null default 'USD',
  payment_method_code text not null,
  sender_reference text not null default '',
  external_transaction_id text not null default '',
  payment_date text not null default '',
  payable_currency text,
  rate_per_usd numeric,
  payable_amount_minor bigint,
  proof_url text,
  note text,
  status text not null default 'pending'
    check (status in ('pending', 'under_review', 'approved', 'rejected', 'cancelled')),
  reviewed_by uuid,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists top_up_requests_user_created_idx
  on public.top_up_requests (user_id, created_at desc);
create index if not exists top_up_requests_created_idx
  on public.top_up_requests (created_at desc);

create table if not exists public.payments (
  payment_id text primary key,
  transaction_id text not null,
  user_id uuid not null,
  wallet_id uuid not null,
  website_id text not null,
  order_id text not null default '',
  service_name text not null default '',
  subscription_plan text,
  amount_minor bigint not null default 0,
  refunded_minor bigint not null default 0,
  currency text not null default 'USD',
  status text not null default 'successful'
    check (status in ('created', 'pending', 'processing', 'successful', 'failed', 'cancelled', 'refunded', 'partially_refunded')),
  idempotency_key text not null default '',
  receipt_number text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payments_user_created_idx
  on public.payments (user_id, created_at desc);
create index if not exists payments_created_idx
  on public.payments (created_at desc);

create table if not exists public.websites (
  website_id text primary key,
  name text not null default '',
  domain text not null default '',
  description text not null default '',
  logo_url text,
  status text not null default 'active' check (status in ('active', 'disabled', 'suspended')),
  webhook_url text,
  ownership_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_methods (
  method_id text primary key,
  code text not null,
  display_name text not null,
  is_enabled boolean not null default true,
  legal_verified boolean not null default false,
  min_amount_minor bigint not null default 100,
  max_amount_minor bigint not null default 500000,
  payable_currency text,
  rate_per_usd numeric,
  account_title text,
  account_number text,
  instructions text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.notifications (
  notification_id text primary key,
  user_id uuid not null,
  event_type text not null default '',
  title text not null default '',
  message text not null default '',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create table if not exists public.user_sessions (
  session_id text primary key,
  user_id uuid not null,
  user_agent text not null default '',
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now()
);
create index if not exists user_sessions_user_created_idx
  on public.user_sessions (user_id, created_at desc);

create table if not exists public.audit_logs (
  log_id text primary key,
  actor_uid uuid,
  actor_role text not null default 'admin',
  action text not null default '',
  target_type text not null default '',
  target_id text not null default '',
  summary text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.support_tickets (
  ticket_id text primary key,
  user_id uuid not null,
  category text not null
    check (category in ('topup', 'payment', 'refund', 'account_security', 'general')),
  subject text not null,
  status text not null default 'open'
    check (status in ('open', 'in_progress', 'waiting_for_user', 'resolved', 'closed')),
  assigned_admin_uid uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_tickets_user_updated_idx
  on public.support_tickets (user_id, updated_at desc);

create table if not exists public.support_ticket_messages (
  message_id text primary key,
  ticket_id text not null references public.support_tickets (ticket_id) on delete cascade,
  sender_uid uuid not null,
  sender_role text not null check (sender_role in ('customer', 'admin')),
  body text not null,
  attachment_url text,
  created_at timestamptz not null default now()
);
create index if not exists support_ticket_messages_ticket_created_idx
  on public.support_ticket_messages (ticket_id, created_at asc);

create table if not exists public.idempotency_records (
  key_id text primary key,
  user_id uuid not null,
  operation text not null default '',
  target_id text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.system_config (
  config_id text primary key default 'platform',
  development_mode boolean not null default false,
  real_money_enabled boolean not null default true,
  default_currency text not null default 'USD',
  default_wallet_balance_minor bigint not null default 100000,
  demo_websites_seeded boolean not null default false,
  compliance_notice text,
  updated_at timestamptz not null default now()
);

create table if not exists public.admins (
  uid uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  tier text not null default 'super_admin'
    check (tier in ('super_admin', 'finance_admin', 'support_admin', 'read_only_admin')),
  created_at timestamptz not null default now()
);

-- Seed the platform system configuration row (idempotent).
insert into public.system_config (config_id)
values ('platform')
on conflict (config_id) do nothing;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.user_private_info enable row level security;
alter table public.wallets enable row level security;
alter table public.wallet_ledger enable row level security;
alter table public.top_up_requests enable row level security;
alter table public.payments enable row level security;
alter table public.websites enable row level security;
alter table public.payment_methods enable row level security;
alter table public.notifications enable row level security;
alter table public.user_sessions enable row level security;
alter table public.audit_logs enable row level security;
alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;
alter table public.idempotency_records enable row level security;
alter table public.system_config enable row level security;
alter table public.admins enable row level security;

-- Read-only policies. All writes flow through SECURITY DEFINER RPC functions,
-- so no INSERT/UPDATE/DELETE policies are granted on these tables.

drop policy if exists users_select on public.users;
create policy users_select on public.users
  for select using (auth.uid() = uid or public.is_admin());

drop policy if exists user_private_info_select on public.user_private_info;
create policy user_private_info_select on public.user_private_info
  for select using (auth.uid() = uid or public.is_admin());

drop policy if exists wallets_select on public.wallets;
create policy wallets_select on public.wallets
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists wallet_ledger_select on public.wallet_ledger;
create policy wallet_ledger_select on public.wallet_ledger
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists top_up_requests_select on public.top_up_requests;
create policy top_up_requests_select on public.top_up_requests
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists payments_select on public.payments;
create policy payments_select on public.payments
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists websites_select on public.websites;
create policy websites_select on public.websites
  for select using (auth.uid() is not null);

drop policy if exists payment_methods_select on public.payment_methods;
create policy payment_methods_select on public.payment_methods
  for select using (auth.uid() is not null);

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists user_sessions_select on public.user_sessions;
create policy user_sessions_select on public.user_sessions
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs
  for select using (public.is_admin());

drop policy if exists support_tickets_select on public.support_tickets;
create policy support_tickets_select on public.support_tickets
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists support_ticket_messages_select on public.support_ticket_messages;
create policy support_ticket_messages_select on public.support_ticket_messages
  for select using (
    public.is_admin()
    or exists (
      select 1 from public.support_tickets t
      where t.ticket_id = support_ticket_messages.ticket_id
        and t.user_id = auth.uid()
    )
  );

drop policy if exists idempotency_records_select on public.idempotency_records;
create policy idempotency_records_select on public.idempotency_records
  for select using (auth.uid() = user_id or public.is_admin());

drop policy if exists system_config_select on public.system_config;
create policy system_config_select on public.system_config
  for select using (auth.uid() is not null);

drop policy if exists admins_select on public.admins;
create policy admins_select on public.admins
  for select using (auth.uid() = uid or public.is_admin());

-- ---------------------------------------------------------------------------
-- API role privileges. PostgREST executes requests as the `anon` and
-- `authenticated` roles, which need table-level GRANTs in addition to RLS.
-- Without these the API fails with: permission denied for table <name> (42501).
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

grant select on all tables in schema public to anon, authenticated;
grant all privileges on all tables in schema public to service_role;

grant execute on all routines in schema public to anon, authenticated, service_role;

alter default privileges in schema public grant select on tables to anon, authenticated;
alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant execute on routines to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Website read hardening.
-- `websites.webhook_url` (plus related secret/key metadata) must not be readable
-- by ordinary authenticated customers. RLS is row-scoped and cannot mask a
-- single column, so customers read a column-safe VIEW and administrators read
-- the full row through a SECURITY DEFINER RPC.
-- ---------------------------------------------------------------------------
create or replace view public.websites_public as
  select website_id, name, domain, description, logo_url, status,
         ownership_verified, created_at, updated_at
  from public.websites
  where status = 'active';

grant select on public.websites_public to authenticated;

-- Drop the broad table-level SELECT so the webhook_url column can no longer be
-- read directly by anon/authenticated clients; they use the view above.
revoke select on public.websites from anon, authenticated;

create or replace function public.list_websites_admin()
returns setof public.websites
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;
  return query select * from public.websites order by created_at desc limit 50;
end;
$$;

grant execute on function public.list_websites_admin() to authenticated;


-- ===========================================================================
-- RPC FUNCTIONS — every client mutation goes through these.
-- ===========================================================================
