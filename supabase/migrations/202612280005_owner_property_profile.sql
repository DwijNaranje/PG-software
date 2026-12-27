-- Owner-managed Gokul PG property profile.
-- The organization row is the canonical property profile used by the workspace.
create or replace function public.get_gokul_pg_property(p_organization_id uuid)
returns table (
  id uuid, name text, phone text, email text, address text,
  city text, state text, pincode text, status text
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.organization_members m
    where m.organization_id = p_organization_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role in ('owner','manager')
  ) then
    raise exception 'Not authorized to view this property' using errcode = '42501';
  end if;

  return query
    select o.id,o.name,o.phone,o.email,o.address,o.city,o.state,o.pincode,o.status
    from public.organizations o
    where o.id = p_organization_id;
end;
$$;

create or replace function public.update_gokul_pg_property(
  p_organization_id uuid,
  p_name text,
  p_phone text,
  p_email text,
  p_address text,
  p_city text,
  p_state text,
  p_pincode text,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
begin
  if not exists (
    select 1 from public.organization_members m
    where m.organization_id = p_organization_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = 'owner'
  ) then
    raise exception 'Only an active Owner can edit or deactivate this property' using errcode = '42501';
  end if;

  if nullif(trim(p_name),'') is null or length(trim(p_name)) > 100 then
    raise exception 'Property name is required and must be 100 characters or fewer';
  end if;
  if p_status not in ('active','inactive') then
    raise exception 'Property status must be active or inactive';
  end if;
  if p_email is not null and length(trim(p_email)) > 254 then
    raise exception 'Email address is too long';
  end if;
  if p_pincode is not null and trim(p_pincode) !~ '^[0-9]{6}$' then
    raise exception 'PIN code must contain exactly 6 digits';
  end if;

  select jsonb_build_object(
    'name',o.name,'phone',o.phone,'email',o.email,'address',o.address,
    'city',o.city,'state',o.state,'pincode',o.pincode,'status',o.status
  ) into v_old
  from public.organizations o where o.id = p_organization_id
  for update;

  if not found then raise exception 'Gokul PG organization not found'; end if;

  update public.organizations
  set name = trim(p_name),
      phone = nullif(trim(coalesce(p_phone,'')),''),
      email = nullif(trim(coalesce(p_email,'')),''),
      address = nullif(trim(coalesce(p_address,'')),''),
      city = nullif(trim(coalesce(p_city,'')),''),
      state = nullif(trim(coalesce(p_state,'')),''),
      pincode = nullif(trim(coalesce(p_pincode,'')),''),
      status = p_status,
      updated_at = now()
  where id = p_organization_id;

  select jsonb_build_object(
    'name',o.name,'phone',o.phone,'email',o.email,'address',o.address,
    'city',o.city,'state',o.state,'pincode',o.pincode,'status',o.status
  ) into v_new
  from public.organizations o where o.id = p_organization_id;

  insert into public.activity_logs(
    organization_id,actor_id,action,entity_type,entity_id,old_values,new_values
  ) values(
    p_organization_id,(select auth.uid()),
    case when p_status = 'inactive' then 'property.deactivated' else 'property.updated' end,
    'property',p_organization_id,v_old,v_new
  );

  return v_new;
end;
$$;

revoke all on function public.get_gokul_pg_property(uuid) from public;
revoke all on function public.update_gokul_pg_property(uuid,text,text,text,text,text,text,text,text) from public;
grant execute on function public.get_gokul_pg_property(uuid) to authenticated;
grant execute on function public.update_gokul_pg_property(uuid,text,text,text,text,text,text,text,text) to authenticated;

notify pgrst, 'reload schema';
