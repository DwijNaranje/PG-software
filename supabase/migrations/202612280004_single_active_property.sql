-- Gokul PG uses exactly one active property per organization.
-- Keep the oldest active record and archive any duplicate active records.
with ranked_active_properties as (
  select id,
         row_number() over (
           partition by organization_id
           order by created_at asc, id asc
         ) as active_rank
  from public.properties
  where status = 'active'
)
update public.properties p
set status = 'inactive'
from ranked_active_properties ranked
where p.id = ranked.id
  and ranked.active_rank > 1;

-- Enforce the one-active-property rule at the database level.
create unique index if not exists properties_one_active_per_org_idx
  on public.properties (organization_id)
  where status = 'active';

-- Owner and Manager can view the single property, but cannot create,
-- edit, deactivate, or add another property.
drop policy if exists properties_staff_insert on public.properties;
drop policy if exists properties_staff_update on public.properties;
