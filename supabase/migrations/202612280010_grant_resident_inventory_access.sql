-- Restore the table privileges required by the authenticated owner/manager UI.
-- RLS policies still enforce organization membership and staff write permissions.
grant select on table
  public.residents,
  public.resident_allocations,
  public.beds,
  public.rooms,
  public.floors,
  public.properties
to authenticated;

-- Inventory is maintained by owners/managers under the existing RLS policies.
grant insert, update on table
  public.beds,
  public.rooms,
  public.floors
to authenticated;

-- Resident creation remains restricted to the audited SECURITY DEFINER RPC.
-- Do not grant direct INSERT/UPDATE on residents or resident_allocations.
notify pgrst, 'reload schema';
