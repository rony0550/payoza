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
