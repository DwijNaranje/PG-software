-- Organization bootstrap, auth profile synchronization and cross-entity integrity.
-- Keep the tenant-scoped complaint key available for maintenance task references.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.complaints'::regclass
      and conname = 'complaints_org_id_id_unique'
  ) then
    alter table public.complaints
      add constraint complaints_org_id_id_unique unique (organization_id,id);
  end if;
end
$$;
-- Fix composite nullable foreign keys: preserve tenant key and prevent silent orphaning.
alter table public.whatsapp_messages
  drop constraint if exists whatsapp_messages_organization_id_resident_id_fkey;
alter table public.whatsapp_messages
  add constraint whatsapp_messages_org_resident_fkey
  foreign key (organization_id,resident_id)
  references public.residents(organization_id,id) on delete restrict;
alter table public.whatsapp_messages
  drop constraint if exists whatsapp_messages_organization_id_template_id_fkey;
alter table public.whatsapp_messages
  add constraint whatsapp_messages_org_template_fkey
  foreign key (organization_id,template_id)
  references public.whatsapp_templates(organization_id,id) on delete restrict;
alter table public.maintenance_tasks
  drop constraint if exists maintenance_tasks_organization_id_complaint_id_fkey;
alter table public.maintenance_tasks
  add constraint maintenance_tasks_org_complaint_fkey
  foreign key (organization_id,complaint_id)
  references public.complaints(organization_id,id) on delete restrict;

-- Ensure the bed belongs to the room selected in the allocation.
alter table public.beds
  add constraint beds_org_room_id_unique unique (organization_id,room_id,id);
alter table public.resident_allocations
  add constraint allocations_bed_must_belong_to_room
  foreign key (organization_id,room_id,bed_id)
  references public.beds(organization_id,room_id,id) on delete restrict;

-- A resident can have only one current bed allocation.
create unique index resident_allocations_one_active_per_resident
  on public.resident_allocations(resident_id)
  where status = 'active';

-- Supabase Auth user creation automatically creates the corresponding profile.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles(id,full_name,phone)
  values (
    new.id,
    nullif(trim(new.raw_user_meta_data ->> 'full_name'),''),
    nullif(trim(new.raw_user_meta_data ->> 'phone'),'')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

-- The first authenticated user who provisions an organization becomes its owner.
create or replace function public.create_organization(p_name text,p_slug text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_org_id uuid;
  v_slug text;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if nullif(trim(p_name),'') is null or length(trim(p_name)) > 100 then
    raise exception 'A valid organization name is required';
  end if;

  v_slug := lower(trim(p_slug));
  v_slug := regexp_replace(v_slug,'[^a-z0-9]+','-','g');
  v_slug := trim(both '-' from v_slug);
  if v_slug = '' or length(v_slug) > 60 then
    raise exception 'A valid organization slug is required';
  end if;

  if exists (
    select 1 from public.organization_members
    where user_id = v_user_id and status = 'active'
  ) then
    raise exception 'This account already belongs to an active organization';
  end if;

  insert into public.organizations(name,slug)
  values(trim(p_name),v_slug)
  returning id into v_org_id;

  insert into public.organization_members(
    organization_id,user_id,role,status,joined_at
  ) values(v_org_id,v_user_id,'owner','active',now());

  insert into public.organization_settings(organization_id)
  values(v_org_id);

  insert into public.activity_logs(
    organization_id,actor_id,action,entity_type,entity_id
  ) values(v_org_id,v_user_id,'organization.created','organization',v_org_id);

  return jsonb_build_object(
    'organization_id',v_org_id,
    'name',trim(p_name),
    'slug',v_slug,
    'role','owner'
  );
end;
$$;

revoke all on function public.create_organization(text,text) from public;
grant execute on function public.create_organization(text,text) to authenticated;

-- Webhook event payloads are server-only and are not exposed to browser roles.
alter table public.whatsapp_webhook_events enable row level security;
revoke all on public.whatsapp_webhook_events from anon,authenticated;

-- Refresh PostgREST after applying the schema changes used by the Admin Console.
notify pgrst, 'reload schema';
