-- Add an explicit room sharing capacity so owners/managers can edit
-- occupancy configuration independently from the descriptive room type.
alter table public.rooms
  add column if not exists sharing_capacity integer not null default 1
  check (sharing_capacity between 1 and 20);

grant select, insert, update on table public.rooms to authenticated;
notify pgrst, 'reload schema';
