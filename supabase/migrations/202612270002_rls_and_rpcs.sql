-- Tenant security helpers and transactional operations.
create or replace function public.is_org_member(target_org uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = target_org
      and m.user_id = (select auth.uid())
      and m.status = 'active' and o.status = 'active'
  );
$$;

create or replace function public.has_org_role(target_org uuid, allowed_roles text[])
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    join public.organizations o on o.id = m.organization_id
    where m.organization_id = target_org
      and m.user_id = (select auth.uid())
      and m.status = 'active' and o.status = 'active'
      and m.role = any(allowed_roles)
  );
$$;

revoke all on function public.is_org_member(uuid) from public;
revoke all on function public.has_org_role(uuid,text[]) from public;
grant execute on function public.is_org_member(uuid) to authenticated;
grant execute on function public.has_org_role(uuid,text[]) to authenticated;

do $$
declare t text;
tenant_tables text[] := array[
  'organization_settings','properties','floors','rooms','beds','residents',
  'resident_contacts','resident_allocations','resident_documents','rent_rules',
  'rent_invoices','rent_invoice_items','payments','payment_allocations',
  'payment_reversals','receipts','security_deposits','deposit_transactions',
  'leaving_notices','resident_checkouts','resident_portal_tokens',
  'whatsapp_accounts','whatsapp_templates','whatsapp_messages',
  'complaints','maintenance_tasks','announcements','expenses',
  'automation_jobs','system_notifications','activity_logs'
];
begin
  foreach t in array tenant_tables loop
    execute format('alter table public.%I enable row level security',t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.is_org_member(organization_id))',
      t || '_member_select',t
    );
  end loop;
end $$;

alter table public.organizations enable row level security;
create policy organizations_member_select on public.organizations
for select to authenticated using (public.is_org_member(id));

alter table public.profiles enable row level security;
create policy profiles_self_select on public.profiles
for select to authenticated using (id = (select auth.uid()));
create policy profiles_self_insert on public.profiles
for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_self_update on public.profiles
for update to authenticated using (id = (select auth.uid()))
with check (id = (select auth.uid()));

alter table public.organization_members enable row level security;
create policy members_self_or_owner_select on public.organization_members
for select to authenticated
using (user_id = (select auth.uid()) or public.has_org_role(organization_id,array['owner']));

do $$
declare t text;
writable_tables text[] := array[
  'properties','floors','rooms','beds','residents','resident_contacts',
  'resident_documents','leaving_notices','complaints','maintenance_tasks',
  'announcements','expenses','organization_settings','rent_rules'
];
begin
  foreach t in array writable_tables loop
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (public.has_org_role(organization_id,array[''owner'',''manager'']))',
      t || '_staff_insert',t
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (public.has_org_role(organization_id,array[''owner'',''manager''])) with check (public.has_org_role(organization_id,array[''owner'',''manager'']))',
      t || '_staff_update',t
    );
  end loop;
end $$;

create policy members_owner_insert on public.organization_members
for insert to authenticated with check (public.has_org_role(organization_id,array['owner']));
create policy members_owner_update on public.organization_members
for update to authenticated using (public.has_org_role(organization_id,array['owner']))
with check (public.has_org_role(organization_id,array['owner']));
create policy organizations_owner_update on public.organizations
for update to authenticated using (public.has_org_role(id,array['owner']))
with check (public.has_org_role(id,array['owner']));

-- Finance write tables intentionally have no client write policies.
-- Mutations are executed through audited, transactional database functions.

create or replace function public.create_resident_with_allocation(
  p_organization_id uuid,p_property_id uuid,p_room_id uuid,p_bed_id uuid,
  p_full_name text,p_phone text,p_whatsapp_number text,p_email text,
  p_joining_date date,p_monthly_rent numeric,p_security_deposit numeric,p_billing_day integer
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_resident_id uuid;
  v_allocation_id uuid;
  v_bed public.beds%rowtype;
begin
  if not public.has_org_role(p_organization_id,array['owner','manager']) then
    raise exception 'Not authorized for this organization' using errcode = '42501';
  end if;
  if nullif(trim(p_full_name),'') is null or nullif(trim(p_phone),'') is null then
    raise exception 'Resident name and phone are required';
  end if;
  if p_monthly_rent < 0 or p_security_deposit < 0 or p_billing_day not between 1 and 28 then
    raise exception 'Invalid rent, deposit or billing day';
  end if;

  select * into v_bed from public.beds
  where id=p_bed_id and organization_id=p_organization_id
    and property_id=p_property_id and room_id=p_room_id
    and operational_status='available'
  for update;
  if not found then raise exception 'Selected bed is not available'; end if;

  if not exists (
    select 1 from public.rooms r
    where r.id=p_room_id and r.organization_id=p_organization_id
      and r.property_id=p_property_id and r.status='active'
  ) then raise exception 'Selected room is invalid or inactive'; end if;

  if exists (select 1 from public.resident_allocations
    where bed_id=p_bed_id and status='active') then
    raise exception 'Selected bed is already occupied';
  end if;
  if exists (select 1 from public.resident_allocations
    where resident_id in (
      select id from public.residents
      where organization_id=p_organization_id and phone=trim(p_phone) and status='active'
    ) and status='active') then
    raise exception 'An active allocation already exists for this resident phone number';
  end if;

  insert into public.residents (
    organization_id,property_id,full_name,phone,whatsapp_number,email,joining_date,status,created_by
  ) values (
    p_organization_id,p_property_id,trim(p_full_name),trim(p_phone),
    nullif(trim(p_whatsapp_number),''),nullif(trim(p_email),''),
    p_joining_date,'active',(select auth.uid())
  ) returning id into v_resident_id;

  insert into public.resident_allocations (
    organization_id,resident_id,property_id,room_id,bed_id,start_date,
    monthly_rent,security_deposit_amount,billing_day,status
  ) values (
    p_organization_id,v_resident_id,p_property_id,p_room_id,p_bed_id,p_joining_date,
    p_monthly_rent,p_security_deposit,p_billing_day,'active'
  ) returning id into v_allocation_id;

  if p_security_deposit > 0 then
    insert into public.security_deposits(organization_id,resident_id,allocation_id,agreed_amount)
    values(p_organization_id,v_resident_id,v_allocation_id,p_security_deposit);
  end if;

  insert into public.activity_logs(organization_id,actor_id,action,entity_type,entity_id,new_values)
  values(p_organization_id,(select auth.uid()),'resident.created','resident',v_resident_id,
    jsonb_build_object('allocation_id',v_allocation_id,'bed_id',p_bed_id));

  return jsonb_build_object('resident_id',v_resident_id,'allocation_id',v_allocation_id,'bed_id',p_bed_id);
end;
$$;
revoke all on function public.create_resident_with_allocation(
  uuid,uuid,uuid,uuid,text,text,text,text,date,numeric,numeric,integer
) from public;
grant execute on function public.create_resident_with_allocation(
  uuid,uuid,uuid,uuid,text,text,text,text,date,numeric,numeric,integer
) to authenticated;

create or replace function public.record_manual_rent_payment(
  p_organization_id uuid,p_resident_id uuid,p_invoice_id uuid,p_amount numeric,
  p_payment_method text,p_transaction_reference text,p_payment_date timestamptz,
  p_idempotency_key text,p_notes text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_invoice public.rent_invoices%rowtype;
  v_payment_id uuid;
  v_receipt_number text;
  v_paid numeric(12,2);
  v_balance numeric(12,2);
begin
  if not public.has_org_role(p_organization_id,array['owner','manager']) then
    raise exception 'Not authorized for this organization' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Payment amount must be positive'; end if;
  if p_payment_method not in ('cash','upi','bank_transfer') then raise exception 'Unsupported payment method'; end if;
  if nullif(trim(p_idempotency_key),'') is null then raise exception 'Idempotency key is required'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_organization_id::text || p_idempotency_key,0));
  if exists (select 1 from public.payments where organization_id=p_organization_id and idempotency_key=p_idempotency_key) then
    return (select jsonb_build_object('payment_id',p.id,'receipt_number',p.receipt_number,'duplicate',true)
      from public.payments p where p.organization_id=p_organization_id and p.idempotency_key=p_idempotency_key);
  end if;

  select * into v_invoice from public.rent_invoices
  where id=p_invoice_id and organization_id=p_organization_id
    and resident_id=p_resident_id and status <> 'cancelled'
  for update;
  if not found then raise exception 'Invoice not found or not payable'; end if;

  select coalesce(sum(pa.allocated_amount),0) into v_paid
  from public.payment_allocations pa join public.payments p on p.id=pa.payment_id
  where pa.organization_id=p_organization_id and pa.invoice_id=p_invoice_id and p.status='confirmed';

  v_balance := v_invoice.total_amount-v_paid;
  if p_amount > v_balance then raise exception 'Payment exceeds invoice balance of %',v_balance; end if;

  v_receipt_number := 'GPG-' || to_char(coalesce(p_payment_date,now()) at time zone 'Asia/Kolkata','YYYYMMDD') || '-' ||
    upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));

  insert into public.payments(
    organization_id,resident_id,receipt_number,idempotency_key,amount,payment_method,
    transaction_reference,payment_date,status,notes,received_by
  ) values(
    p_organization_id,p_resident_id,v_receipt_number,p_idempotency_key,p_amount,p_payment_method,
    nullif(trim(p_transaction_reference),''),coalesce(p_payment_date,now()),'confirmed',p_notes,(select auth.uid())
  ) returning id into v_payment_id;

  insert into public.payment_allocations(organization_id,payment_id,invoice_id,allocated_amount)
  values(p_organization_id,v_payment_id,p_invoice_id,p_amount);

  insert into public.receipts(organization_id,payment_id,receipt_number)
  values(p_organization_id,v_payment_id,v_receipt_number);

  v_paid := v_paid+p_amount;
  update public.rent_invoices set status=case
    when v_paid >= total_amount then 'paid'
    when v_paid > 0 then 'partially_paid'
    else 'pending' end
  where id=p_invoice_id and organization_id=p_organization_id;

  insert into public.activity_logs(organization_id,actor_id,action,entity_type,entity_id,new_values)
  values(p_organization_id,(select auth.uid()),'payment.recorded','payment',v_payment_id,
    jsonb_build_object('amount',p_amount,'invoice_id',p_invoice_id,'receipt_number',v_receipt_number));

  return jsonb_build_object(
    'payment_id',v_payment_id,'receipt_number',v_receipt_number,
    'invoice_balance',v_invoice.total_amount-v_paid,
    'invoice_status',case when v_paid >= v_invoice.total_amount then 'paid' else 'partially_paid' end,
    'duplicate',false
  );
end;
$$;
revoke all on function public.record_manual_rent_payment(
  uuid,uuid,uuid,numeric,text,text,timestamptz,text,text
) from public;
grant execute on function public.record_manual_rent_payment(
  uuid,uuid,uuid,numeric,text,text,timestamptz,text,text
) to authenticated;
