-- Optional resident identity details and emergency contact.
alter table public.residents
  add column if not exists govt_id_type text,
  add column if not exists govt_id_number text,
  add column if not exists govt_id_photo_path text;

-- Private bucket: resident identity images must never be publicly accessible.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('resident-identity','resident-identity',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];

drop policy if exists "resident identity upload by org members" on storage.objects;
create policy "resident identity upload by org members"
on storage.objects for insert to authenticated
with check (
  bucket_id='resident-identity'
  and (storage.foldername(name))[1] is not null
  and public.has_org_role(((storage.foldername(name))[1])::uuid,array['owner','manager'])
);

drop policy if exists "resident identity read by org members" on storage.objects;
create policy "resident identity read by org members"
on storage.objects for select to authenticated
using (
  bucket_id='resident-identity'
  and public.has_org_role(((storage.foldername(name))[1])::uuid,array['owner','manager'])
);

drop policy if exists "resident identity delete by org members" on storage.objects;
create policy "resident identity delete by org members"
on storage.objects for delete to authenticated
using (
  bucket_id='resident-identity'
  and public.has_org_role(((storage.foldername(name))[1])::uuid,array['owner','manager'])
);

create or replace function public.update_resident_optional_details(
  p_organization_id uuid,
  p_resident_id uuid,
  p_emergency_contact_phone text,
  p_govt_id_type text,
  p_govt_id_number text,
  p_govt_id_photo_path text
)
returns void language plpgsql security definer set search_path=''
as $$
begin
  if not public.has_org_role(p_organization_id,array['owner','manager']) then
    raise exception 'Not authorized for this organization' using errcode='42501';
  end if;
  update public.residents
  set emergency_contact_phone=nullif(trim(p_emergency_contact_phone),''),
      govt_id_type=nullif(trim(p_govt_id_type),''),
      govt_id_number=nullif(trim(p_govt_id_number),''),
      govt_id_photo_path=nullif(trim(p_govt_id_photo_path),''),
      updated_at=now()
  where id=p_resident_id and organization_id=p_organization_id;
  if not found then raise exception 'Resident not found'; end if;
end;
$$;

revoke all on function public.update_resident_optional_details(uuid,uuid,text,text,text,text) from public;
grant execute on function public.update_resident_optional_details(uuid,uuid,text,text,text,text) to authenticated;
