-- Fix service-role access used by the admin-provision-staff Edge Function.
-- The function authenticates the caller, then checks system_admins with the
-- service-role client. RLS bypass does not replace SQL table privileges.
grant usage on schema public to service_role;
grant select, insert, update, delete, references, trigger
  on table public.system_admins to service_role;

-- Keep the signed-in administrator's own role lookup available to the app
-- while preserving row-level filtering to the active account only.
grant select on table public.system_admins to authenticated;
drop policy if exists system_admins_self_select on public.system_admins;
create policy system_admins_self_select
  on public.system_admins
  for select
  to authenticated
  using (user_id = (select auth.uid()) and is_active = true);

-- Explicitly restore PostgREST's schema cache after privilege/policy changes.
notify pgrst, 'reload schema';
