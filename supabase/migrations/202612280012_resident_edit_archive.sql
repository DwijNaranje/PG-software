-- Resident profile maintenance. "Delete" is an archive operation so rent,
-- payment, deposit, receipt and checkout history is never destroyed.
create or replace function public.update_resident_profile(
  p_organization_id uuid,
  p_resident_id uuid,
  p_full_name text,
  p_phone text,
  p_whatsapp_number text,
  p_email text,
  p_emergency_contact_phone text,
  p_govt_id_type text,
  p_govt_id_number text,
  p_joining_date date
)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if not public.has_org_role(p_organization_id,array['owner','manager']) then
    raise exception 'Not authorized for this organization' using errcode='42501';
  end if;
  if nullif(trim(p_full_name),'') is null or nullif(trim(p_phone),'') is null then
    raise exception 'Resident name and mobile number are required';
  end if;
  update public.residents
  set full_name=trim(p_full_name),
      phone=trim(p_phone),
      whatsapp_number=nullif(trim(p_whatsapp_number),''),
      email=nullif(trim(p_email),''),
      emergency_contact_phone=nullif(trim(p_emergency_contact_phone),''),
      govt_id_type=nullif(trim(p_govt_id_type),''),
      govt_id_number=nullif(trim(p_govt_id_number),''),
      joining_date=p_joining_date,
      updated_at=now()
  where id=p_resident_id and organization_id=p_organization_id;
  if not found then raise exception 'Resident not found'; end if;
  insert into public.activity_logs(organization_id,actor_id,action,entity_type,entity_id)
  values(p_organization_id,(select auth.uid()),'resident.updated','resident',p_resident_id);
end;
$$;
revoke all on function public.update_resident_profile(uuid,uuid,text,text,text,text,text,text,text,date) from public;
grant execute on function public.update_resident_profile(uuid,uuid,text,text,text,text,text,text,text,date) to authenticated;

create or replace function public.archive_resident(
  p_organization_id uuid,
  p_resident_id uuid
)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if not public.has_org_role(p_organization_id,array['owner','manager']) then
    raise exception 'Not authorized for this organization' using errcode='42501';
  end if;
  update public.residents
  set status='archived',updated_at=now()
  where id=p_resident_id and organization_id=p_organization_id
    and status <> 'archived';
  if not found then raise exception 'Resident not found or already archived'; end if;
  update public.resident_allocations
  set status='completed',end_date=coalesce(end_date,current_date)
  where organization_id=p_organization_id and resident_id=p_resident_id and status='active';
  insert into public.activity_logs(organization_id,actor_id,action,entity_type,entity_id)
  values(p_organization_id,(select auth.uid()),'resident.archived','resident',p_resident_id);
end;
$$;
revoke all on function public.archive_resident(uuid,uuid) from public;
grant execute on function public.archive_resident(uuid,uuid) to authenticated;
