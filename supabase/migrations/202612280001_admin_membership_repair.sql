-- Repair/verify the staff membership API surface for the single Gokul PG tenant.
-- The table may already exist on older projects; this migration is deliberately idempotent.
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','manager')),
  permissions jsonb not null default '{}'::jsonb,
  status text not null default 'invited' check (status in ('invited','active','suspended')),
  invited_at timestamptz,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id,user_id),
  unique (organization_id,id)
);

create index if not exists organization_members_user_status_idx
  on public.organization_members(user_id,status);

alter table public.organization_members enable row level security;
grant select, insert, update on public.organization_members to authenticated;
grant all on public.organization_members to service_role;

drop policy if exists members_self_or_owner_select on public.organization_members;
create policy members_self_or_owner_select on public.organization_members
for select to authenticated
using (user_id = (select auth.uid()) or public.has_org_role(organization_id,array['owner']));

drop policy if exists members_owner_insert on public.organization_members;
create policy members_owner_insert on public.organization_members
for insert to authenticated
with check (public.has_org_role(organization_id,array['owner']));

drop policy if exists members_owner_update on public.organization_members;
create policy members_owner_update on public.organization_members
for update to authenticated
using (public.has_org_role(organization_id,array['owner']))
with check (public.has_org_role(organization_id,array['owner']));

-- Ensure the known platform administrator has the active database role record.
insert into public.system_admins(user_id,is_active)
select id,true
from auth.users
where lower(email) = 'dwijnaranjex12@gmail.com'
on conflict (user_id) do update set is_active = true;

-- Tell PostgREST to refresh its schema cache so the Admin Console can see the table.
notify pgrst, 'reload schema';
