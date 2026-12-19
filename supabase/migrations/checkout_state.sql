-- ---------------------------------------------------------------------------
-- Durable storage for transient checkout state.
-- ---------------------------------------------------------------------------
-- Two pieces of state used to live only in local JSON files under
-- .paynova-data/ on the app container:
--   * checkout-requests.json  -> checkout requests + One-Time OTP material
--   * webhook-deliveries.json -> de-duplication log of delivered webhooks
--
-- That filesystem is ephemeral on Render, so a restart / redeploy / spin-down
-- between "create request" and "verify OTP" lost the request
-- ("Checkout request not found or expired.") and re-armed the delivery log,
-- risking duplicate `payment.succeeded` activations.
--
-- These tables are now the source of truth. `checkout_requests` holds OTP
-- material (otp_salt / otp_hmac), so both tables are only ever touched by the
-- Payoza backend through the service_role:
--   * RLS enabled with NO policies -> default deny for anon/authenticated
--   * anon/authenticated GRANTs revoked defensively (see api_grants.sql)

create table if not exists public.checkout_requests (
  request_id text primary key,
  website_id text not null,
  website_name text not null default '',
  website_domain text not null default '',
  website_logo_url text,
  customer_email text not null,
  amount_minor bigint not null,
  currency text not null default 'USD',
  service_name text not null default '',
  order_id text not null default '',
  status text not null default 'awaiting_otp'
    check (status in ('awaiting_otp', 'otp_generated', 'otp_verified', 'settled', 'expired', 'locked')),
  created_at_utc timestamptz not null default now(),
  expires_at_ms bigint not null,
  otp_salt text,
  otp_hmac text,
  otp_expires_at_ms bigint,
  otp_attempts integer not null default 0,
  authorized_uid text,
  payment_id text,
  transaction_id text,
  receipt_number text,
  settled_at_utc timestamptz
);

create index if not exists checkout_requests_email_idx
  on public.checkout_requests (customer_email, created_at_utc desc);
create index if not exists checkout_requests_authorized_uid_idx
  on public.checkout_requests (authorized_uid);
create index if not exists checkout_requests_expires_idx
  on public.checkout_requests (expires_at_ms);

alter table public.checkout_requests enable row level security;
revoke all on public.checkout_requests from anon, authenticated;
grant all privileges on public.checkout_requests to service_role;

create table if not exists public.webhook_deliveries (
  payment_id text primary key,
  delivered_at timestamptz not null default now()
);

alter table public.webhook_deliveries enable row level security;
revoke all on public.webhook_deliveries from anon, authenticated;
grant all privileges on public.webhook_deliveries to service_role;
