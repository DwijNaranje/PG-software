-- Keep the operational properties row in sync with the canonical
-- organization/property profile. Rooms, rooms and beds reference properties.id,
-- while the Property screen edits organizations through the profile RPC.
-- This migration bridges those two models and repairs existing organizations.

create or replace function public.sync_property_inventory_for_org(p_organization_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org public.organizations%rowtype;
  v_property_id uuid;
begin
  select * into v_org
  from public.organizations
  where id = p_organization_id;

  if not found then
    return null;
  end if;

  if v_org.status <> 'active' then
    update public.properties
    set status = 'inactive', updated_at = now()
    where organization_id = v_org.id and status = 'active';
    return null;
  end if;

  select id into v_property_id
  from public.properties
  where organization_id = v_org.id and status = 'active'
  order by created_at asc, id asc
  limit 1
  for update;

  if v_property_id is null then
    insert into public.properties (
      organization_id, name, address, city, state, pincode, status
    ) values (
      v_org.id, v_org.name, v_org.address, v_org.city, v_org.state, v_org.pincode, 'active'
    )
    returning id into v_property_id;
  else
    update public.properties
    set name = v_org.name,
        address = v_org.address,
        city = v_org.city,
        state = v_org.state,
        pincode = v_org.pincode,
        updated_at = now()
    where id = v_property_id;
  end if;

  return v_property_id;
end;
$$;

revoke all on function public.sync_property_inventory_for_org(uuid) from public;
revoke all on function public.sync_property_inventory_for_org(uuid) from anon, authenticated;

create or replace function public.trigger_sync_property_inventory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.sync_property_inventory_for_org(new.id);
  return new;
end;
$$;

revoke all on function public.trigger_sync_property_inventory() from public;

drop trigger if exists organizations_sync_property_inventory on public.organizations;
create trigger organizations_sync_property_inventory
after insert or update of name, address, city, state, pincode, status
on public.organizations
for each row
execute function public.trigger_sync_property_inventory();

-- Backfill the one active operational property for every active organization.
do $$
declare
  v_org record;
begin
  for v_org in
    select id from public.organizations where status = 'active'
  loop
    perform public.sync_property_inventory_for_org(v_org.id);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
