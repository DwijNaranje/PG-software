-- Tighten cross-entity consistency and prevent client-side allocation writes.
alter table public.floors
  add constraint floors_org_property_id_unique unique (organization_id,property_id,id);
alter table public.rooms
  add constraint rooms_org_property_id_unique unique (organization_id,property_id,id);
alter table public.beds
  add constraint beds_org_property_room_id_unique unique (organization_id,property_id,room_id,id);

alter table public.rooms
  add constraint rooms_floor_must_belong_to_property
  foreign key (organization_id,property_id,floor_id)
  references public.floors(organization_id,property_id,id) on delete restrict;
alter table public.beds
  add constraint beds_room_must_belong_to_property
  foreign key (organization_id,property_id,room_id)
  references public.rooms(organization_id,property_id,id) on delete restrict;
alter table public.residents
  add constraint residents_org_property_id_unique unique (organization_id,property_id,id);
alter table public.resident_allocations
  add constraint allocations_room_must_belong_to_property
  foreign key (organization_id,property_id,room_id)
  references public.rooms(organization_id,property_id,id) on delete restrict;
alter table public.resident_allocations
  add constraint allocations_resident_id_unique unique (organization_id,resident_id,id);

alter table public.rent_invoices
  add constraint invoices_resident_allocation_consistency
  foreign key (organization_id,resident_id,allocation_id)
  references public.resident_allocations(organization_id,resident_id,id) on delete restrict;
alter table public.rent_invoices
  add constraint invoices_org_resident_id_unique unique (organization_id,resident_id,id);
alter table public.security_deposits
  add constraint deposits_resident_allocation_consistency
  foreign key (organization_id,resident_id,allocation_id)
  references public.resident_allocations(organization_id,resident_id,id) on delete restrict;
alter table public.leaving_notices
  add constraint notices_resident_allocation_consistency
  foreign key (organization_id,resident_id,allocation_id)
  references public.resident_allocations(organization_id,resident_id,id) on delete restrict;
alter table public.resident_checkouts
  add constraint checkouts_resident_allocation_consistency
  foreign key (organization_id,resident_id,allocation_id)
  references public.resident_allocations(organization_id,resident_id,id) on delete restrict;

-- Payment allocations must connect the same resident on both sides.
alter table public.payments
  add constraint payments_org_resident_id_unique unique (organization_id,resident_id,id);
alter table public.payment_allocations add column resident_id uuid;
update public.payment_allocations pa
set resident_id = p.resident_id
from public.payments p
where p.id = pa.payment_id and p.organization_id = pa.organization_id;
alter table public.payment_allocations alter column resident_id set not null;
alter table public.payment_allocations
  add constraint payment_allocations_payment_resident_fk
  foreign key (organization_id,resident_id,payment_id)
  references public.payments(organization_id,resident_id,id) on delete restrict;
alter table public.payment_allocations
  add constraint payment_allocations_invoice_resident_fk
  foreign key (organization_id,resident_id,invoice_id)
  references public.rent_invoices(organization_id,resident_id,id) on delete restrict;

create or replace function public.set_payment_allocation_resident()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_resident_id uuid;
begin
  select p.resident_id into v_resident_id
  from public.payments p
  where p.id = new.payment_id and p.organization_id = new.organization_id;
  if v_resident_id is null then raise exception 'Payment does not exist in this organization'; end if;
  if new.resident_id is not null and new.resident_id <> v_resident_id then
    raise exception 'Payment allocation resident mismatch';
  end if;
  new.resident_id := v_resident_id;
  return new;
end;
$$;
create trigger payment_allocation_resident_guard
before insert on public.payment_allocations
for each row execute procedure public.set_payment_allocation_resident();

-- Bed allocation is a transactional RPC operation, not a general table write.
drop policy if exists resident_allocations_staff_insert on public.resident_allocations;
drop policy if exists resident_allocations_staff_update on public.resident_allocations;

-- A client-side membership insert can invite managers only, never create an owner.
drop policy if exists members_owner_insert on public.organization_members;
create policy members_owner_insert on public.organization_members
for insert to authenticated
with check (
  role = 'manager' and status = 'invited'
  and public.has_org_role(organization_id,array['owner'])
);

-- Membership changes are managed by audited backend workflows, not direct table updates.
drop policy if exists members_owner_update on public.organization_members;
