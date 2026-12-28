-- Reports read access for security-deposit balances and ledger entries.
-- Tenant isolation remains enforced by the existing *_member_select RLS policies.
-- Deposit writes continue through audited registration/checkout database functions.
grant select on table
  public.security_deposits,
  public.deposit_transactions
to authenticated;
