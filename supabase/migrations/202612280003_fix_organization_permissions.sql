-- The staff provisioning Edge Function uses the Supabase service-role key.
-- RLS bypass alone is not enough: PostgreSQL table privileges are also required.
-- Grant the function the minimum table access it needs for its admin workflow.
grant usage on schema public to service_role;

grant select, insert, update, delete
  on table public.organizations to service_role;

grant select, insert, update, delete
  on table public.organization_settings to service_role;

grant select, insert, update, delete
  on table public.profiles to service_role;

grant select, insert, update, delete
  on table public.organization_members to service_role;

-- Authenticated users should only see their own profile; the service-role
-- function handles profile creation and membership assignment.
grant select on table public.organizations to authenticated;
grant select on table public.organization_settings to authenticated;

notify pgrst, 'reload schema';
