-- ============================================================================
-- Payoza — RPC functions: wallet, top-ups, payments, websites, methods.
-- Run AFTER schema.sql and functions_account.sql.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Top-up requests
-- ---------------------------------------------------------------------------
create or replace function public.submit_add_money_request(
  p_amount_minor bigint,
  p_payment_method_code text,
  p_sender_reference text,
  p_external_transaction_id text,
  p_payment_date text,
  p_payable_currency text default null,
  p_rate_per_usd numeric default null,
  p_payable_amount_minor bigint default null,
  p_proof_url text default null,
  p_note text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_request text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  v_request := public.gen_id('topup');

  insert into public.top_up_requests
    (request_id, user_id, wallet_id, amount_minor, currency, payment_method_code,
     sender_reference, external_transaction_id, payment_date,
     payable_currency, rate_per_usd, payable_amount_minor, proof_url, note, status)
  values (
    v_request, v_uid, v_uid, p_amount_minor, 'USD', p_payment_method_code,
    coalesce(p_sender_reference, ''), coalesce(p_external_transaction_id, ''), coalesce(p_payment_date, ''),
    case when p_payable_currency is not null and length(trim(p_payable_currency)) between 2 and 10
         then upper(trim(p_payable_currency)) else null end,
    case when p_rate_per_usd is not null and p_rate_per_usd > 0 then round(p_rate_per_usd, 4) else null end,
    case when p_payable_amount_minor is not null and p_payable_amount_minor > 0 then p_payable_amount_minor else null end,
    case when p_proof_url is not null then left(p_proof_url, 512) else null end,
    case when p_note is not null then left(p_note, 500) else null end,
    'pending'
  );

  insert into public.notifications (notification_id, user_id, event_type, title, message, is_read)
  values (
    public.gen_id('notif'), v_uid, 'topup.submitted', 'Add Money Request Submitted',
    'Your USD Add Money request (' || v_request || ') is pending administrator review.', false
  );

  return v_request;
end;
$$;

create or replace function public.cancel_top_up_request(p_request_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;
  update public.top_up_requests
    set status = 'cancelled', updated_at = now()
    where request_id = p_request_id
      and user_id = auth.uid()
      and status in ('pending', 'under_review');
end;
$$;

create or replace function public.approve_top_up_request_admin(p_request_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.top_up_requests;
  v_wallet public.wallets;
  v_new_balance bigint;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;

  select * into v_req from public.top_up_requests where request_id = p_request_id for update;
  if not found then
    raise exception 'Top-up request not found.';
  end if;
  if v_req.status not in ('pending', 'under_review') then
    raise exception 'Cannot approve request in status "%". Duplicate approvals are blocked.', v_req.status;
  end if;

  select * into v_wallet from public.wallets where user_id = v_req.wallet_id for update;
  if not found then
    raise exception 'Customer wallet not found.';
  end if;

  v_new_balance := v_wallet.available_balance_minor + v_req.amount_minor;

  update public.wallets
    set available_balance_minor = v_new_balance,
        total_added_minor = total_added_minor + v_req.amount_minor,
        updated_at = now()
    where user_id = v_req.wallet_id;

  update public.top_up_requests
    set status = 'approved', reviewed_by = auth.uid(), updated_at = now()
    where request_id = p_request_id;

  insert into public.wallet_ledger
    (ledger_id, wallet_id, user_id, transaction_id, entry_type, credit_minor, debit_minor,
     balance_after_minor, reference_type, reference_id, description, actor_id)
  values (
    public.gen_id('led'), v_req.wallet_id, v_req.user_id, upper(public.gen_id('TXN')),
    'credit', v_req.amount_minor, 0, v_new_balance, 'topup', p_request_id,
    'Approved Add Money via ' || v_req.payment_method_code || ' (' || v_req.external_transaction_id || ')',
    auth.uid()
  );

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'super_admin', 'topup.approved', 'topUpRequest', p_request_id,
    'Approved USD Add Money request ' || p_request_id || ' for ' || v_req.amount_minor::text || ' cents.'
  );

  insert into public.notifications (notification_id, user_id, event_type, title, message, is_read)
  values (
    public.gen_id('notif'), v_req.user_id, 'topup.approved', 'Add Money Approved',
    'Your Add Money request (' || p_request_id || ') has been approved and credited to your USD wallet.', false
  );
end;
$$;

create or replace function public.reject_top_up_request_admin(
  p_request_id text,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.top_up_requests;
  v_clean text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;
  v_clean := trim(coalesce(p_reason, ''));
  if length(v_clean) < 3 then
    raise exception 'Provide a clear rejection reason.';
  end if;

  select * into v_req from public.top_up_requests where request_id = p_request_id for update;
  if not found then
    raise exception 'Top-up request not found.';
  end if;
  if v_req.status not in ('pending', 'under_review') then
    raise exception 'Request is already %.', v_req.status;
  end if;

  update public.top_up_requests
    set status = 'rejected', reviewed_by = auth.uid(),
        rejection_reason = left(v_clean, 500), updated_at = now()
    where request_id = p_request_id;

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'super_admin', 'topup.rejected', 'topUpRequest', p_request_id,
    left('Rejected Add Money request ' || p_request_id || ': ' || v_clean, 400)
  );

  insert into public.notifications (notification_id, user_id, event_type, title, message, is_read)
  values (
    public.gen_id('notif'), v_req.user_id, 'topup.rejected', 'Add Money Request Rejected',
    left('Your request (' || p_request_id || ') was rejected: ' || v_clean, 500), false
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Central wallet payment (idempotent, atomic)
-- ---------------------------------------------------------------------------
create or replace function public.execute_central_payment(
  p_website_id text,
  p_order_id text,
  p_service_name text,
  p_subscription_plan text,
  p_amount_minor bigint,
  p_idempotency_key text
)
returns setof public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_wallet public.wallets;
  v_site public.websites;
  v_existing text;
  v_payment_id text;
  v_ledger text;
  v_txn text;
  v_receipt text;
  v_new_balance bigint;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  select target_id into v_existing
    from public.idempotency_records
    where key_id = p_idempotency_key;

  if v_existing is not null then
    if exists (select 1 from public.payments where payment_id = v_existing) then
      return query select * from public.payments where payment_id = v_existing;
      return;
    end if;
    raise exception 'Duplicate payment blocked by idempotency check.';
  end if;

  select * into v_site from public.websites where website_id = p_website_id;
  if not found then
    raise exception 'Selected website is not registered.';
  end if;
  if v_site.status <> 'active' then
    raise exception 'This website is currently disabled for payments.';
  end if;

  select * into v_wallet from public.wallets where user_id = v_uid for update;
  if not found then
    raise exception 'Customer wallet not found.';
  end if;
  if v_wallet.status <> 'active' then
    raise exception 'Wallet is %. Payments are restricted.', v_wallet.status;
  end if;
  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;
  if v_wallet.available_balance_minor < p_amount_minor then
    raise exception 'Insufficient USD wallet balance. Please submit an Add Money request first.';
  end if;

  v_new_balance := v_wallet.available_balance_minor - p_amount_minor;
  update public.wallets
    set available_balance_minor = v_new_balance,
        total_spent_minor = total_spent_minor + p_amount_minor,
        updated_at = now()
    where user_id = v_uid;

  v_payment_id := public.gen_id('pay');
  v_txn := upper(public.gen_id('TXN'));
  v_receipt := 'PNV-' || right((extract(epoch from clock_timestamp()) * 1000)::bigint::text, 8);

  insert into public.payments
    (payment_id, transaction_id, user_id, wallet_id, website_id, order_id, service_name,
     subscription_plan, amount_minor, refunded_minor, currency, status,
     idempotency_key, receipt_number)
  values (
    v_payment_id, v_txn, v_uid, v_uid, p_website_id,
    coalesce(trim(p_order_id), ''), coalesce(trim(p_service_name), ''),
    nullif(trim(coalesce(p_subscription_plan, '')), ''),
    p_amount_minor, 0, 'USD', 'successful',
    p_idempotency_key, v_receipt
  );

  v_ledger := public.gen_id('led');
  insert into public.wallet_ledger
    (ledger_id, wallet_id, user_id, transaction_id, entry_type, credit_minor, debit_minor,
     balance_after_minor, reference_type, reference_id, description, actor_id)
  values (
    v_ledger, v_uid, v_uid, v_txn, 'debit', 0, p_amount_minor,
    v_new_balance, 'payment', v_payment_id,
    'Payment to ' || v_site.name || ' (' || trim(p_service_name) || ')', v_uid
  );

  insert into public.idempotency_records (key_id, user_id, operation, target_id)
  values (p_idempotency_key, v_uid, 'payment_capture', v_payment_id);

  insert into public.notifications (notification_id, user_id, event_type, title, message, is_read)
  values (
    public.gen_id('notif'), v_uid, 'payment.succeeded', 'Payment Successful',
    'Paid for ' || trim(p_service_name) || ' on ' || v_site.name || ' (Receipt ' || v_receipt || ').', false
  );

  return query select * from public.payments where payment_id = v_payment_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Checkout settlement for an explicit user (server-side / service-role only)
-- ---------------------------------------------------------------------------
-- Same atomic wallet debit + ledger write as public.execute_central_payment,
-- except the target customer is passed explicitly (p_user_id) instead of being
-- derived from auth.uid(). This lets the trusted Payoza backend settle a
-- verified One-Time OTP checkout immediately, even when the customer's
-- dashboard is not open.
--
-- SECURITY: this function can debit ANY wallet, so it must never be reachable
-- from anon/authenticated PostgREST requests. EXECUTE is revoked from those
-- roles and granted to service_role only (see migrations/api_grants.sql).
create or replace function public.settle_checkout_payment_for_user(
  p_user_id uuid,
  p_website_id text,
  p_order_id text,
  p_service_name text,
  p_subscription_plan text,
  p_amount_minor bigint,
  p_idempotency_key text
)
returns setof public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := p_user_id;
  v_wallet public.wallets;
  v_site public.websites;
  v_existing text;
  v_payment_id text;
  v_ledger text;
  v_txn text;
  v_receipt text;
  v_new_balance bigint;
begin
  if v_uid is null then
    raise exception 'A target user id is required for checkout settlement.';
  end if;

  select target_id into v_existing
    from public.idempotency_records
    where key_id = p_idempotency_key;

  if v_existing is not null then
    if exists (select 1 from public.payments where payment_id = v_existing) then
      return query select * from public.payments where payment_id = v_existing;
      return;
    end if;
    raise exception 'Duplicate payment blocked by idempotency check.';
  end if;

  select * into v_site from public.websites where website_id = p_website_id;
  if not found then
    raise exception 'Selected website is not registered.';
  end if;
  if v_site.status <> 'active' then
    raise exception 'This website is currently disabled for payments.';
  end if;

  select * into v_wallet from public.wallets where user_id = v_uid for update;
  if not found then
    raise exception 'Customer wallet not found.';
  end if;
  if v_wallet.status <> 'active' then
    raise exception 'Wallet is %. Payments are restricted.', v_wallet.status;
  end if;
  if p_amount_minor is null or p_amount_minor <= 0 then
    raise exception 'Payment amount must be greater than zero.';
  end if;
  if v_wallet.available_balance_minor < p_amount_minor then
    raise exception 'Insufficient USD wallet balance. Please submit an Add Money request first.';
  end if;

  v_new_balance := v_wallet.available_balance_minor - p_amount_minor;
  update public.wallets
    set available_balance_minor = v_new_balance,
        total_spent_minor = total_spent_minor + p_amount_minor,
        updated_at = now()
    where user_id = v_uid;

  v_payment_id := public.gen_id('pay');
  v_txn := upper(public.gen_id('TXN'));
  v_receipt := 'PNV-' || right((extract(epoch from clock_timestamp()) * 1000)::bigint::text, 8);

  insert into public.payments
    (payment_id, transaction_id, user_id, wallet_id, website_id, order_id, service_name,
     subscription_plan, amount_minor, refunded_minor, currency, status,
     idempotency_key, receipt_number)
  values (
    v_payment_id, v_txn, v_uid, v_uid, p_website_id,
    coalesce(trim(p_order_id), ''), coalesce(trim(p_service_name), ''),
    nullif(trim(coalesce(p_subscription_plan, '')), ''),
    p_amount_minor, 0, 'USD', 'successful',
    p_idempotency_key, v_receipt
  );

  v_ledger := public.gen_id('led');
  insert into public.wallet_ledger
    (ledger_id, wallet_id, user_id, transaction_id, entry_type, credit_minor, debit_minor,
     balance_after_minor, reference_type, reference_id, description, actor_id)
  values (
    v_ledger, v_uid, v_uid, v_txn, 'debit', 0, p_amount_minor,
    v_new_balance, 'payment', v_payment_id,
    'Payment to ' || v_site.name || ' (' || trim(p_service_name) || ')', v_uid
  );

  insert into public.idempotency_records (key_id, user_id, operation, target_id)
  values (p_idempotency_key, v_uid, 'checkout_settlement', v_payment_id);

  insert into public.notifications (notification_id, user_id, event_type, title, message, is_read)
  values (
    public.gen_id('notif'), v_uid, 'payment.succeeded', 'Payment Successful',
    'Paid for ' || trim(p_service_name) || ' on ' || v_site.name || ' (Receipt ' || v_receipt || ').', false
  );

  return query select * from public.payments where payment_id = v_payment_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Websites
-- ---------------------------------------------------------------------------
create or replace function public.set_website_status_admin(
  p_website_id text,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;
  if p_status not in ('active', 'disabled') then
    raise exception 'Status must be active or disabled.';
  end if;
  if not exists (select 1 from public.websites where website_id = p_website_id) then
    raise exception 'Website record not found.';
  end if;

  update public.websites set status = p_status, updated_at = now() where website_id = p_website_id;

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'admin', 'website.status_updated', 'website', p_website_id,
    'Updated website ' || p_website_id || ' status to ' || p_status || '.'
  );
end;
$$;

create or replace function public.delete_website_admin(p_website_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;
  delete from public.websites where website_id = p_website_id;

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'admin', 'website.deleted', 'website', p_website_id,
    'Deleted connected website ' || p_website_id || ' from Payoza.'
  );
end;
$$;

create or replace function public.register_external_website_admin(
  p_website_id text,
  p_name text,
  p_domain text,
  p_description text default null,
  p_logo_url text default null,
  p_webhook_url text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;

  insert into public.websites
    (website_id, name, domain, description, logo_url, webhook_url, status, ownership_verified)
  values (
    p_website_id, coalesce(p_name, ''), coalesce(p_domain, ''), coalesce(p_description, ''),
    nullif(trim(coalesce(p_logo_url, '')), ''), nullif(trim(coalesce(p_webhook_url, '')), ''),
    'active', true
  )
  on conflict (website_id) do update
    set name = excluded.name,
        domain = excluded.domain,
        description = excluded.description,
        logo_url = coalesce(excluded.logo_url, public.websites.logo_url),
        webhook_url = coalesce(excluded.webhook_url, public.websites.webhook_url),
        status = 'active',
        ownership_verified = true,
        updated_at = now();

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'admin', 'register_external_website', 'website', p_website_id,
    'Connected external website ' || coalesce(p_name, '') || ' (' || coalesce(p_domain, '') || ') to Payoza checkout'
  );
end;
$$;

create or replace function public.update_website_webhook_admin(
  p_website_id text,
  p_webhook_url text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;
  if not exists (select 1 from public.websites where website_id = p_website_id) then
    raise exception 'Website record not found.';
  end if;

  update public.websites
    set webhook_url = left(trim(coalesce(p_webhook_url, '')), 512), updated_at = now()
    where website_id = p_website_id;

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'admin', 'website.webhook_updated', 'website', p_website_id,
    case when coalesce(trim(p_webhook_url), '') <> ''
         then 'Configured fulfillment webhook for ' || p_website_id || '.'
         else 'Cleared fulfillment webhook for ' || p_website_id || '.' end
  );
end;
$$;

create or replace function public.update_website_logo_admin(
  p_website_id text,
  p_logo_url text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;
  if not exists (select 1 from public.websites where website_id = p_website_id) then
    raise exception 'Website record not found.';
  end if;

  update public.websites
    set logo_url = left(trim(coalesce(p_logo_url, '')), 512), updated_at = now()
    where website_id = p_website_id;

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'admin', 'website.logo_updated', 'website', p_website_id,
    'Updated logo for website ' || p_website_id || '.'
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Payment methods
-- ---------------------------------------------------------------------------
create or replace function public.update_payment_method_admin(
  p_method_id text,
  p_updates jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;
  if not exists (select 1 from public.payment_methods where method_id = p_method_id) then
    raise exception 'Payment method not found.';
  end if;

  update public.payment_methods
    set display_name = case when p_updates ? 'displayName' then trim(p_updates ->> 'displayName') else display_name end,
        account_number = case when p_updates ? 'accountNumber' then trim(p_updates ->> 'accountNumber') else account_number end,
        account_title = case when p_updates ? 'accountTitle' then trim(p_updates ->> 'accountTitle') else account_title end,
        instructions = case when p_updates ? 'instructions' then trim(p_updates ->> 'instructions') else instructions end,
        is_enabled = case when p_updates ? 'isEnabled' then (p_updates ->> 'isEnabled')::boolean else is_enabled end,
        min_amount_minor = case when p_updates ? 'minAmountMinor' then (p_updates ->> 'minAmountMinor')::bigint else min_amount_minor end,
        max_amount_minor = case when p_updates ? 'maxAmountMinor' then (p_updates ->> 'maxAmountMinor')::bigint else max_amount_minor end,
        payable_currency = case when p_updates ? 'payableCurrency' then upper(trim(p_updates ->> 'payableCurrency')) else payable_currency end,
        rate_per_usd = case when p_updates ? 'ratePerUsd' then (p_updates ->> 'ratePerUsd')::numeric else rate_per_usd end,
        updated_at = now()
    where method_id = p_method_id;

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'admin', 'update_payment_method', 'paymentMethod', p_method_id,
    'Updated payment method configuration for ' || p_method_id
  );
end;
$$;

create or replace function public.create_payment_method_admin(
  p_method_id text,
  p_code text,
  p_display_name text,
  p_account_number text,
  p_account_title text,
  p_instructions text,
  p_payable_currency text,
  p_rate_per_usd numeric,
  p_min_amount_minor bigint,
  p_max_amount_minor bigint,
  p_is_enabled boolean
)
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;
  if exists (select 1 from public.payment_methods where method_id = p_method_id) then
    raise exception 'Payment method % already exists.', p_code;
  end if;

  insert into public.payment_methods
    (method_id, code, display_name, is_enabled, legal_verified, min_amount_minor, max_amount_minor,
     payable_currency, rate_per_usd, account_title, account_number, instructions)
  values (
    p_method_id, p_code, p_display_name, coalesce(p_is_enabled, true), false,
    p_min_amount_minor, p_max_amount_minor, p_payable_currency, p_rate_per_usd,
    left(coalesce(nullif(trim(coalesce(p_account_title, '')), ''), p_display_name), 120),
    left(coalesce(p_account_number, ''), 120), left(coalesce(p_instructions, ''), 1000)
  );

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'admin', 'create_payment_method', 'paymentMethod', p_method_id,
    'Added payment method ' || p_display_name || ' (' || p_code || ') at 1 USD = ' || p_rate_per_usd::text || ' ' || p_payable_currency
  );

  return p_method_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
create or replace function public.mark_notification_read(p_notification_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;
  update public.notifications
    set is_read = true
    where notification_id = p_notification_id and user_id = auth.uid();
end;
$$;
