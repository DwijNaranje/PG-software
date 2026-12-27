-- Allow staff to remove unused inventory records from Rooms & Beds.
-- Existing foreign keys intentionally use RESTRICT, so rooms/beds with resident
-- history cannot be deleted. The UI explains the dependency and requires removal
-- of child inventory first.
grant delete on table public.floors, public.rooms, public.beds to authenticated;

drop policy if exists floors_staff_delete on public.floors;
create policy floors_staff_delete on public.floors
for delete to authenticated
using (public.has_org_role(organization_id,array['owner','manager']));

drop policy if exists rooms_staff_delete on public.rooms;
create policy rooms_staff_delete on public.rooms
for delete to authenticated
using (public.has_org_role(organization_id,array['owner','manager']));

drop policy if exists beds_staff_delete on public.beds;
create policy beds_staff_delete on public.beds
for delete to authenticated
using (public.has_org_role(organization_id,array['owner','manager']));

notify pgrst, 'reload schema';
