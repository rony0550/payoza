-- API role privileges for PostgREST.
-- PostgREST executes requests as the `anon` and `authenticated` roles, which
-- need table-level GRANTs in addition to RLS. Without these the API fails with:
-- permission denied for table <name> (42501).
grant usage on schema public to anon, authenticated, service_role;

grant select on all tables in schema public to anon, authenticated;
grant all privileges on all tables in schema public to service_role;

grant execute on all routines in schema public to anon, authenticated, service_role;

alter default privileges in schema public grant select on tables to anon, authenticated;
alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant execute on routines to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Service-role-only routines: lock down after the blanket grants above.
-- settle_checkout_payment_for_user() can debit ANY wallet by uid, so it must
-- never be reachable from anon/authenticated PostgREST requests.
-- ---------------------------------------------------------------------------
revoke execute on function public.settle_checkout_payment_for_user(uuid, text, text, text, text, bigint, text) from public, anon, authenticated;
grant execute on function public.settle_checkout_payment_for_user(uuid, text, text, text, text, bigint, text) to service_role;

-- ---------------------------------------------------------------------------
-- Connected websites store webhook secrets and API-key hashes, so they must
-- never be reachable from anon/authenticated PostgREST requests. RLS is enabled
-- with no policies (default deny); these GRANTs are revoked as defence in depth
-- against the blanket table grants issued above (which are also applied by
-- `alter default privileges` to any table created afterwards).
-- ---------------------------------------------------------------------------
revoke all on public.connected_websites from anon, authenticated;
grant all privileges on public.connected_websites to service_role;

-- ---------------------------------------------------------------------------
-- Checkout state (requests + OTP material) and the webhook delivery log must
-- only ever be reached by the Payoza backend through the service_role. As with
-- connected_websites, these GRANTs are re-revoked here so the blanket table
-- grants above cannot re-expose them (checkout_state.sql applies the same
-- lockdown; this file is meant to be run last).
-- ---------------------------------------------------------------------------
revoke all on public.checkout_requests from anon, authenticated;
grant all privileges on public.checkout_requests to service_role;

revoke all on public.webhook_deliveries from anon, authenticated;
grant all privileges on public.webhook_deliveries to service_role;
