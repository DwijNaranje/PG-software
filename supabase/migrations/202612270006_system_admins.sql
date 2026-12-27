-- Platform-level staff administrators are separate from tenant organization members.
-- No browser-side role creation is permitted; provision admins through the Supabase SQL editor.
create table if not exists public.system_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  is_active boolean not null default true,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.system_admins enable row level security;
revoke all on public.system_admins from anon, authenticated;
grant select on public.system_admins to authenticated;

drop policy if exists system_admins_self_select on public.system_admins;

create policy system_admins_self_select
on public.system_admins
for select to authenticated
using (user_id = (select auth.uid()) and is_active = true);
