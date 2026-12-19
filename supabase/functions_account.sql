-- ============================================================================
-- Payoza — RPC functions (SECURITY DEFINER).
-- Run AFTER schema.sql. Every function authorizes the caller via auth.uid()
-- and mirrors the atomic behaviour that Firestore runTransaction() provided.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Account / workspace
-- ---------------------------------------------------------------------------
create or replace function public.ensure_customer_account_and_wallet(
  p_full_name text default null,
  p_email text default null,
  p_phone text default null,
  p_accept_terms boolean default false,
  p_preferred_language text default 'en',
  p_preferred_theme text default 'light',
  p_timezone text default 'UTC',
  p_email_verified boolean default false,
  p_avatar_url text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_default bigint;
  v_wallet public.wallets;
  v_opening_id text;
  v_txn text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;

  insert into public.users (uid, full_name, email_verified, preferred_language, preferred_theme, timezone)
  values (
    v_uid,
    coalesce(nullif(left(trim(coalesce(p_full_name, '')), 120), ''), 'Payoza Customer'),
    coalesce(p_email_verified, false),
    coalesce(nullif(p_preferred_language, ''), 'en'),
    coalesce(nullif(p_preferred_theme, ''), 'light'),
    coalesce(nullif(p_timezone, ''), 'UTC')
  )
  on conflict (uid) do update
    set full_name = case
          when p_full_name is not null and length(trim(p_full_name)) >= 2
            then left(trim(p_full_name), 120)
          else users.full_name
        end,
        email_verified = users.email_verified or coalesce(p_email_verified, false),
        updated_at = now();

  insert into public.user_private_info (uid, email, phone, avatar_url, terms_accepted_at)
  values (
    v_uid,
    coalesce(nullif(left(trim(coalesce(p_email, '')), 254), ''), 'unknown@payoza.local'),
    left(coalesce(p_phone, ''), 32),
    left(p_avatar_url, 512),
    case when p_accept_terms then now() else null end
  )
  on conflict (uid) do update
    set phone = case when p_phone is not null then left(trim(p_phone), 32) else user_private_info.phone end,
        email = case when coalesce(trim(user_private_info.email), '') = '' then coalesce(nullif(left(trim(coalesce(p_email, '')), 254), ''), user_private_info.email) else user_private_info.email end,
        updated_at = now();

  select default_wallet_balance_minor into v_default
    from public.system_config where config_id = 'platform';
  v_default := coalesce(v_default, 100000);

  select * into v_wallet from public.wallets where user_id = v_uid;
  v_opening_id := 'led_opening_' || v_uid::text;
  v_txn := 'TXN-OPEN-' || upper(left(replace(v_uid::text, '-', ''), 8));

  if not found then
    insert into public.wallets (wallet_id, user_id, available_balance_minor, total_added_minor, total_spent_minor, status)
    values (v_uid, v_uid, v_default, v_default, 0, 'active');

    if v_default > 0 then
      insert into public.wallet_ledger
        (ledger_id, wallet_id, user_id, transaction_id, entry_type, credit_minor, debit_minor,
         balance_after_minor, reference_type, reference_id, description, actor_id)
      values
        (v_opening_id, v_uid, v_uid, v_txn, 'credit', v_default, 0,
         v_default, 'adjustment', v_uid::text,
         'Default initial wallet balance ($' || (v_default / 100)::text || ')', v_uid)
      on conflict (ledger_id) do nothing;
    end if;
  else
    if not exists (select 1 from public.wallet_ledger where ledger_id = v_opening_id)
       and v_default > 0 and v_wallet.status = 'active' then
      update public.wallets
        set available_balance_minor = available_balance_minor + v_default,
            total_added_minor = total_added_minor + v_default,
            updated_at = now()
        where user_id = v_uid
        returning * into v_wallet;

      insert into public.wallet_ledger
        (ledger_id, wallet_id, user_id, transaction_id, entry_type, credit_minor, debit_minor,
         balance_after_minor, reference_type, reference_id, description, actor_id)
      values
        (v_opening_id, v_uid, v_uid, v_txn, 'credit', v_default, 0,
         v_wallet.available_balance_minor, 'adjustment', v_uid::text,
         'Default initial wallet balance ($' || (v_default / 100)::text || ')', v_uid)
      on conflict (ledger_id) do nothing;
    end if;
  end if;
end;
$$;

create or replace function public.record_user_session(p_user_agent text default 'Payoza Web Client')
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_id text;
begin
  if v_uid is null then
    raise exception 'Authentication required.';
  end if;
  v_id := public.gen_id('sess');
  insert into public.user_sessions (session_id, user_id, user_agent, status)
  values (v_id, v_uid, left(coalesce(p_user_agent, 'Payoza Web Client'), 280), 'active');
  return v_id;
end;
$$;

create or replace function public.revoke_user_session(p_session_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;
  update public.user_sessions
    set status = 'revoked'
    where session_id = p_session_id and user_id = auth.uid();
end;
$$;

create or replace function public.revoke_other_user_sessions(p_session_ids text[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;
  update public.user_sessions
    set status = 'revoked'
    where session_id = any(p_session_ids) and user_id = auth.uid();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.update_customer_preferences(
  p_full_name text default null,
  p_preferred_language text default null,
  p_preferred_theme text default null,
  p_timezone text default null,
  p_phone text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  update public.users
    set full_name = case when p_full_name is not null then left(trim(p_full_name), 120) else full_name end,
        preferred_language = coalesce(p_preferred_language, preferred_language),
        preferred_theme = coalesce(p_preferred_theme, preferred_theme),
        timezone = case when p_timezone is not null then left(trim(p_timezone), 64) else timezone end,
        updated_at = now()
    where uid = auth.uid();

  if p_phone is not null then
    update public.user_private_info
      set phone = left(trim(p_phone), 32), updated_at = now()
      where uid = auth.uid();
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin account / wallet management
-- ---------------------------------------------------------------------------
create or replace function public.update_user_account_status_admin(
  p_target_uid uuid,
  p_new_status text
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
  if p_new_status not in ('active', 'suspended') then
    raise exception 'Invalid account status.';
  end if;
  if p_target_uid = auth.uid() and p_new_status = 'suspended' then
    raise exception 'You cannot suspend your own administrator account.';
  end if;
  if not exists (select 1 from public.users where uid = p_target_uid) then
    raise exception 'Customer account not found.';
  end if;

  update public.users
    set account_status = p_new_status, updated_at = now()
    where uid = p_target_uid;

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'admin',
    case when p_new_status = 'suspended' then 'suspend_user_account' else 'activate_user_account' end,
    'user', p_target_uid::text,
    'Administrator set account status to ' || p_new_status || ' for user ' || p_target_uid::text || '.'
  );
end;
$$;

create or replace function public.update_user_wallet_status_admin(
  p_target_uid uuid,
  p_new_status text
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
  if p_new_status not in ('active', 'suspended', 'restricted') then
    raise exception 'Invalid wallet status.';
  end if;
  if not exists (select 1 from public.wallets where user_id = p_target_uid) then
    raise exception 'User wallet not found.';
  end if;

  update public.wallets
    set status = p_new_status, updated_at = now()
    where user_id = p_target_uid;

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'admin', 'update_wallet_status', 'wallet',
    p_target_uid::text,
    'Administrator set wallet status to ' || p_new_status || ' for user ' || p_target_uid::text || '.'
  );
end;
$$;

create or replace function public.adjust_user_wallet_balance_admin(
  p_target_uid uuid,
  p_direction text,
  p_amount_minor bigint,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.wallets;
  v_clean text;
  v_ledger text;
  v_txn text;
  v_next bigint;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;
  v_clean := left(trim(coalesce(p_reason, '')), 220);
  if length(v_clean) < 3 then
    raise exception 'Provide an adjustment reason (at least 3 characters).';
  end if;
  if p_direction not in ('credit', 'debit') then
    raise exception 'Direction must be credit or debit.';
  end if;
  if p_amount_minor is null or p_amount_minor <= 0 or p_amount_minor > 100000000 then
    raise exception 'Adjustment amount must be greater than $0.00 USD.';
  end if;

  select * into v_wallet from public.wallets where user_id = p_target_uid for update;
  if not found then
    raise exception 'User wallet not found.';
  end if;

  if p_direction = 'debit' and v_wallet.available_balance_minor < p_amount_minor then
    raise exception 'Cannot debit more than the customer current available USD balance.';
  end if;

  if p_direction = 'credit' then
    v_next := v_wallet.available_balance_minor + p_amount_minor;
    update public.wallets
      set available_balance_minor = v_next,
          total_added_minor = total_added_minor + p_amount_minor,
          updated_at = now()
      where user_id = p_target_uid;
  else
    v_next := v_wallet.available_balance_minor - p_amount_minor;
    update public.wallets
      set available_balance_minor = v_next, updated_at = now()
      where user_id = p_target_uid;
  end if;

  v_ledger := public.gen_id('led');
  v_txn := 'TXN-ADJ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

  insert into public.wallet_ledger
    (ledger_id, wallet_id, user_id, transaction_id, entry_type, credit_minor, debit_minor,
     balance_after_minor, reference_type, reference_id, description, actor_id)
  values (
    v_ledger, p_target_uid, p_target_uid, v_txn, p_direction,
    case when p_direction = 'credit' then p_amount_minor else 0 end,
    case when p_direction = 'debit' then p_amount_minor else 0 end,
    v_next, 'adjustment', p_target_uid::text,
    left('Admin ' || p_direction || ': ' || v_clean, 300), auth.uid()
  );

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'admin', 'admin_wallet_' || p_direction, 'wallet',
    p_target_uid::text,
    'Admin ' || p_direction || ' $' || (p_amount_minor / 100)::text || ' on wallet ' || p_target_uid::text || ' (' || v_clean || ').'
  );

  insert into public.notifications (notification_id, user_id, event_type, title, message, is_read)
  values (
    public.gen_id('notif'), p_target_uid, 'wallet_adjustment',
    case when p_direction = 'credit' then 'Wallet Credited by Administrator' else 'Wallet Adjusted by Administrator' end,
    left((case when p_direction = 'credit' then '+' else '-' end) || '$' || (p_amount_minor / 100)::text || ' · ' || v_clean, 500),
    false
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- System config / catalog
-- ---------------------------------------------------------------------------
create or replace function public.ensure_default_catalog_for_admin()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;

  insert into public.payment_methods
    (method_id, code, display_name, is_enabled, legal_verified, min_amount_minor, max_amount_minor,
     payable_currency, rate_per_usd, account_title, account_number, instructions)
  values
    ('method_bkash_personal', 'BKASH_PERSONAL', 'bKash (Personal)', true, false, 100, 50000,
     'BDT', 122, 'Payoza bKash Personal', '01712345678',
     'Send money to the bKash Personal number above, then enter your sender bKash number and Transaction ID (TrxID) below.'),
    ('method_usd_skrill', 'SKRILL_USD', 'Skrill', true, false, 500, 100000,
     'USD', 1, 'Payoza Skrill Account', 'skrill@payoza.internal',
     'Send USD to the Skrill email above, then enter your Skrill email and Transaction ID below.'),
    ('method_neteller_usd', 'NETELLER_USD', 'Neteller', true, false, 500, 100000,
     'USD', 1, 'Payoza Neteller Account', 'neteller@payoza.internal',
     'Send USD to the Neteller email above, then enter your Neteller email and Transaction ID below.'),
    ('method_rizon_usd', 'RIZON_USD', 'Rizon', true, false, 100, 500000,
     'USD', 1, 'Rizon Username', '@payoza_rizon',
     'Send USD to the Rizon username above inside the Rizon app, then enter your Rizon username and Transaction ID below.')
  on conflict (method_id) do nothing;

  update public.payment_methods
    set is_enabled = false, updated_at = now()
    where method_id = 'method_usd_bank_wire' and is_enabled = true;

  update public.payment_methods
    set payable_currency = case when payable_currency is null or trim(payable_currency) = '' then code_currency(code) else payable_currency end,
        rate_per_usd = case when rate_per_usd is null or rate_per_usd <= 0 then 1 else rate_per_usd end,
        updated_at = now()
    where payable_currency is null or rate_per_usd is null or rate_per_usd <= 0;

  update public.system_config
    set development_mode = false,
        real_money_enabled = true,
        default_wallet_balance_minor = coalesce(default_wallet_balance_minor, 100000),
        updated_at = now()
    where config_id = 'platform';
end;
$$;

-- Small helper used above to derive the default currency for a method code.
create or replace function public.code_currency(p_code text)
returns text
language sql
immutable
as $$
  select case when p_code = 'BKASH_PERSONAL' then 'BDT' else 'USD' end;
$$;

create or replace function public.update_default_wallet_balance_admin(
  p_new_default_balance_minor bigint,
  p_also_set_my_wallet boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.wallets;
  v_delta bigint;
  v_ledger text;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Administrator access required';
  end if;
  if p_new_default_balance_minor is null or p_new_default_balance_minor < 0 or p_new_default_balance_minor > 100000000 then
    raise exception 'Default balance must be between $0.00 and $1,000,000.00 USD.';
  end if;

  update public.system_config
    set development_mode = false,
        real_money_enabled = true,
        compliance_notice = '',
        default_wallet_balance_minor = p_new_default_balance_minor,
        updated_at = now()
    where config_id = 'platform';

  if p_also_set_my_wallet then
    select * into v_wallet from public.wallets where user_id = auth.uid() for update;
    if found then
      v_delta := p_new_default_balance_minor - v_wallet.available_balance_minor;
      if v_delta <> 0 then
        v_ledger := public.gen_id('led');
        update public.wallets
          set available_balance_minor = p_new_default_balance_minor,
              total_added_minor = case when v_delta > 0 then total_added_minor + v_delta else total_added_minor end,
              updated_at = now()
          where user_id = auth.uid();

        insert into public.wallet_ledger
          (ledger_id, wallet_id, user_id, transaction_id, entry_type, credit_minor, debit_minor,
           balance_after_minor, reference_type, reference_id, description, actor_id)
        values (
          v_ledger, auth.uid(), auth.uid(),
          upper(public.gen_id('TXN')),
          case when v_delta > 0 then 'credit' else 'reversal' end,
          case when v_delta > 0 then v_delta else 0 end,
          case when v_delta < 0 then abs(v_delta) else 0 end,
          p_new_default_balance_minor, 'adjustment', auth.uid()::text,
          'Admin updated wallet balance to $' || (p_new_default_balance_minor / 100)::text,
          auth.uid()
        );
      end if;
    end if;
  end if;

  insert into public.audit_logs (log_id, actor_uid, actor_role, action, target_type, target_id, summary)
  values (
    public.gen_id('audit'), auth.uid(), 'super_admin', 'systemConfig.defaultBalanceUpdated',
    'systemConfig', 'platform',
    'Updated default initial wallet balance to $' || (p_new_default_balance_minor / 100)::text || '.'
  );
end;
$$;
