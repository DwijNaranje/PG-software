-- Private buckets; object keys start with the organization UUID.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
 ('resident-documents','resident-documents',false,10485760,array['image/jpeg','image/png','application/pdf']),
 ('resident-photos','resident-photos',false,5242880,array['image/jpeg','image/png','image/webp']),
 ('rent-receipts','rent-receipts',false,10485760,array['application/pdf']),
 ('maintenance-attachments','maintenance-attachments',false,10485760,array['image/jpeg','image/png','application/pdf']),
 ('pg-branding','pg-branding',false,5242880,array['image/jpeg','image/png','image/webp','image/svg+xml'])
on conflict(id) do nothing;

create policy "Tenant members can read private PG files"
on storage.objects for select to authenticated
using (
  bucket_id in ('resident-documents','resident-photos','rent-receipts','maintenance-attachments','pg-branding')
  and public.is_org_member((storage.foldername(name))[1]::uuid)
);

create policy "Tenant staff can upload PG files"
on storage.objects for insert to authenticated
with check (
  bucket_id in ('resident-documents','resident-photos','rent-receipts','maintenance-attachments','pg-branding')
  and public.has_org_role((storage.foldername(name))[1]::uuid,array['owner','manager'])
);

create policy "Tenant staff can update PG files"
on storage.objects for update to authenticated
using (
  bucket_id in ('resident-documents','resident-photos','rent-receipts','maintenance-attachments','pg-branding')
  and public.has_org_role((storage.foldername(name))[1]::uuid,array['owner','manager'])
)
with check (
  bucket_id in ('resident-documents','resident-photos','rent-receipts','maintenance-attachments','pg-branding')
  and public.has_org_role((storage.foldername(name))[1]::uuid,array['owner','manager'])
);

create policy "Tenant owners can delete PG files"
on storage.objects for delete to authenticated
using (
  bucket_id in ('resident-documents','resident-photos','rent-receipts','maintenance-attachments','pg-branding')
  and public.has_org_role((storage.foldername(name))[1]::uuid,array['owner'])
);
