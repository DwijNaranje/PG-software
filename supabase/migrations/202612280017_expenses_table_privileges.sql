-- Allow authenticated property staff to read and record operating expenses.
-- Row-level security remains the authority for tenant and owner/manager scoping.
-- The existing expenses_staff_insert / expenses_staff_update policies restrict writes
-- to owner and manager roles within the matching organization.
grant select, insert, update on table public.expenses to authenticated;
