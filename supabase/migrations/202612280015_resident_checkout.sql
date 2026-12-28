-- Resident leaving notice and controlled checkout workflow.
create or replace function public.complete_resident_checkout(
  p_organization_id uuid,
  p_resident_id uuid,
  p_allocation_id uuid,
  p_actual_leaving_date date,
  p_deductions numeric default 0,
  p_inspection_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allocation public.resident_allocations%rowtype;
  v_deposit public.security_deposits%rowtype;
  v_deposit_received numeric(12,2) := 0;
  v_deposit_refunded numeric(12,2) := 0;
  v_deposit_deducted numeric(12,2) := 0;
  v_rent_due numeric(12,2) := 0;
  v_refund numeric(12,2) := 0;
  v_checkout_id uuid;
begin
  if not public.has_org_role(p_organization_id,array['owner','manager']) then
    raise exception 'Not authorized for this organization' using errcode='42501';
  end if;
  if p_actual_leaving_date is null or p_deductions is null or p_deductions < 0 then
    raise exception 'Invalid checkout date or deductions';
  end if;

  select * into v_allocation
  from public.resident_allocations
  where id=p_allocation_id and organization_id=p_organization_id
    and resident_id=p_resident_id and status='active'
  for update;
  if not found then raise exception 'Active resident allocation not found'; end if;

  if exists(select 1 from public.resident_checkouts where organization_id=p_organization_id and allocation_id=p_allocation_id) then
    raise exception 'This allocation has already been checked out';
  end if;

  select coalesce(sum(i.total_amount),0)-coalesce(sum(coalesce(sum_paid.amount,0)),0)
    into v_rent_due
  from public.rent_invoices i
  left join lateral (
    select sum(pa.allocated_amount) amount
    from public.payment_allocations pa
    join public.payments p on p.id=pa.payment_id and p.status='confirmed'
    where pa.organization_id=p_organization_id and pa.invoice_id=i.id
  ) sum_paid on true
  where i.organization_id=p_organization_id and i.resident_id=p_resident_id
    and i.allocation_id=p_allocation_id and i.status <> 'cancelled';
  v_rent_due := greatest(coalesce(v_rent_due,0),0);

  select * into v_deposit from public.security_deposits
  where organization_id=p_organization_id and allocation_id=p_allocation_id
  for update;
  if found then
    -- The resident registration flow stores the move-in deposit in agreed_amount.
    -- Older registrations did not create a separate 'received' transaction, so use
    -- the agreed amount as the collected amount when no receipt transaction exists.
    select
      coalesce(sum(amount) filter(where transaction_type='received'),0),
      coalesce(sum(amount) filter(where transaction_type='refund'),0),
      coalesce(sum(amount) filter(where transaction_type='deduction'),0)
    into v_deposit_received,v_deposit_refunded,v_deposit_deducted
    from public.deposit_transactions
    where organization_id=p_organization_id and deposit_id=v_deposit.id;
    if v_deposit_received=0 and v_deposit.agreed_amount>0 then
      v_deposit_received := v_deposit.agreed_amount;
      insert into public.deposit_transactions(organization_id,deposit_id,transaction_type,amount,description,approved_by)
      values(p_organization_id,v_deposit.id,'received',v_deposit.agreed_amount,'Security deposit received at resident move-in (legacy registration)',(select auth.uid()));
    end if;
  end if;
  if p_deductions > greatest(v_deposit_received-v_deposit_refunded-v_deposit_deducted,0) then
    raise exception 'Deductions exceed the available refundable security deposit';
  end if;
  v_refund := greatest(v_deposit_received-v_deposit_refunded-v_deposit_deducted-p_deductions,0);

  insert into public.resident_checkouts(
    organization_id,resident_id,allocation_id,actual_leaving_date,pending_rent,
    deposit_refund,deductions,inspection_notes,completed_by
  ) values(
    p_organization_id,p_resident_id,p_allocation_id,p_actual_leaving_date,
    v_rent_due,v_refund,p_deductions,nullif(trim(p_inspection_notes),''),(select auth.uid())
  ) returning id into v_checkout_id;

  if v_deposit.id is not null then
    if p_deductions>0 then
      insert into public.deposit_transactions(organization_id,deposit_id,transaction_type,amount,description,approved_by)
      values(p_organization_id,v_deposit.id,'deduction',p_deductions,'Checkout deductions', (select auth.uid()));
    end if;
    if v_refund>0 then
      insert into public.deposit_transactions(organization_id,deposit_id,transaction_type,amount,description,approved_by)
      values(p_organization_id,v_deposit.id,'refund',v_refund,'Security deposit refund at checkout', (select auth.uid()));
    end if;
  end if;

  update public.resident_allocations set status='completed',end_date=p_actual_leaving_date
  where id=p_allocation_id and organization_id=p_organization_id;
  update public.residents set status='checked_out',updated_at=now()
  where id=p_resident_id and organization_id=p_organization_id;
  update public.leaving_notices set notice_status='completed'
  where organization_id=p_organization_id and allocation_id=p_allocation_id
    and notice_status in ('submitted','approved');

  insert into public.activity_logs(organization_id,actor_id,action,entity_type,entity_id,new_values)
  values(p_organization_id,(select auth.uid()),'resident.checked_out','resident_checkout',v_checkout_id,
    jsonb_build_object('resident_id',p_resident_id,'allocation_id',p_allocation_id,
      'pending_rent',v_rent_due,'deposit_refund',v_refund,'deductions',p_deductions));

  return jsonb_build_object('checkout_id',v_checkout_id,'pending_rent',v_rent_due,
    'deposit_refund',v_refund,'deductions',p_deductions);
end;
$$;
revoke all on function public.complete_resident_checkout(uuid,uuid,uuid,date,numeric,text) from public;
grant execute on function public.complete_resident_checkout(uuid,uuid,uuid,date,numeric,text) to authenticated;

grant select,insert,update on public.leaving_notices to authenticated;
grant select on public.resident_checkouts to authenticated;
