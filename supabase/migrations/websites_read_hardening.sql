-- ============================================================================
-- Payoza — website read hardening (run on existing databases).
--
-- Problem: `public.websites` was readable by any authenticated user via the
-- `websites_select` RLS policy (`auth.uid() is not null`), which exposed
-- `webhook_url` to every logged-in customer. RLS is row-scoped and cannot mask
-- a single column, so access is split:
--   * customers  -> the column-safe `websites_public` VIEW (no webhook_url)
--   * admins     -> the SECURITY DEFINER RPC `list_websites_admin()`
--
-- Run this once in the Supabase SQL editor on already-provisioned projects.
-- schema.sql already contains these statements for fresh installs.
-- ============================================================================

create or replace view public.websites_public as
  select website_id, name, domain, description, logo_url, status,
         ownership_verified, created_at, updated_at
  from public.websites
  where status = 'active';

grant select on public.websites_public to authenticated;

-- Remove the broad table-level SELECT so webhook_url can no longer be read
-- directly by anon/authenticated clients.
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
