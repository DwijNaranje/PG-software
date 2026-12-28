-- Finance read access for owner/manager workspace.
-- Existing tenant SELECT policies from 202612270002_rls_and_rpcs.sql remain in force.
-- This grants read-only access; all finance mutations stay behind audited RPCs.
grant select on table
  public.rent_invoices,
  public.rent_invoice_items,
  public.payments,
  public.payment_allocations,
  public.payment_reversals,
  public.receipts
to authenticated;
