-- Restore the authenticated table privileges required by the Rooms & Beds UI.
-- RLS policies from 202612270002_rls_and_rpcs.sql continue to enforce tenant
-- membership and Owner/Manager write access; SQL grants alone do not bypass RLS.

grant usage on schema public to authenticated;

-- The Rooms & Beds page must resolve the single active property before it can
-- load or create floors, rooms, and beds.
grant select on table public.properties to authenticated;

-- Inventory reads and Owner/Manager writes are constrained by the existing
-- *_member_select and *_staff_insert / *_staff_update RLS policies.
grant select, insert, update on table public.floors to authenticated;
grant select, insert, update on table public.rooms to authenticated;
grant select, insert, update on table public.beds to authenticated;

-- Used only to calculate occupied-bed counts. Allocation writes remain
-- restricted to the transactional resident onboarding function.
grant select on table public.resident_allocations to authenticated;

notify pgrst, 'reload schema';
