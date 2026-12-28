-- Rent & payments: idempotent monthly invoice generation.
-- Security deposits are deliberately excluded; they remain in security_deposits/deposit_transactions.
create or replace function public.generate_monthly_rent_invoices(
  p_organization_id uuid,
  p_billing_month date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month date := date_trunc('month', p_billing_month)::date;
  v_created integer := 0;
begin
  if not public.has_org_role(p_organization_id,array['owner','manager']) then
    raise exception 'Not authorized for this organization' using errcode='42501';
  end if;
  if v_month is null then raise exception 'Billing month is required'; end if;

  insert into public.rent_invoices(
    organization_id,resident_id,allocation_id,invoice_number,billing_month,
    issue_date,due_date,subtotal,discount,total_amount,status
  )
  select
    a.organization_id,a.resident_id,a.id,
    'RENT-' || to_char(v_month,'YYYYMM') || '-' || upper(substr(replace(a.id::text,'-',''),1,8)),
    v_month,current_date,
    make_date(extract(year from v_month)::int,extract(month from v_month)::int,
      least(a.billing_day,extract(day from (v_month + interval '1 month - 1 day'))::int)),
    a.monthly_rent,0,a.monthly_rent,
    case when current_date > make_date(extract(year from v_month)::int,extract(month from v_month)::int,
      least(a.billing_day,extract(day from (v_month + interval '1 month - 1 day'))::int))
      then 'overdue' else 'pending' end
  from public.resident_allocations a
  join public.residents r on r.id=a.resident_id and r.organization_id=a.organization_id
  where a.organization_id=p_organization_id
    and a.status='active' and r.status in ('active','notice_period')
    and a.start_date < (v_month + interval '1 month')::date
    and (a.end_date is null or a.end_date >= v_month)
  on conflict (organization_id,resident_id,allocation_id,billing_month) do nothing;

  get diagnostics v_created = row_count;
  return jsonb_build_object('created',v_created,'billing_month',v_month);
end;
$$;
revoke all on function public.generate_monthly_rent_invoices(uuid,date) from public;
grant execute on function public.generate_monthly_rent_invoices(uuid,date) to authenticated;
