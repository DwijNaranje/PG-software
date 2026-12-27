-- Gokul PG: initial multi-tenant domain schema.
-- All currency uses NUMERIC and all tenant-owned business rows carry organization_id.
create extension if not exists pgcrypto;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_path text,
  phone text,
  email text,
  address text,
  city text,
  state text,
  pincode text,
  currency text not null default 'INR' check (currency = 'INR'),
  timezone text not null default 'Asia/Kolkata',
  status text not null default 'active' check (status in ('active','suspended','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','manager')),
  permissions jsonb not null default '{}'::jsonb,
  status text not null default 'invited' check (status in ('invited','active','suspended')),
  invited_at timestamptz,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  unique (organization_id,user_id),
  unique (organization_id,id)
);

create table public.organization_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  default_currency text not null default 'INR',
  default_rent_due_day int not null default 5 check (default_rent_due_day between 1 and 28),
  default_notice_period_days int not null default 30 check (default_notice_period_days between 0 and 365),
  receipt_prefix text not null default 'GPG',
  resident_portal_enabled boolean not null default true,
  whatsapp_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  name text not null,
  address text,
  city text,
  state text,
  pincode text,
  status text not null default 'active' check (status in ('active','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id)
);

create table public.floors (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  name text not null,
  floor_number int,
  created_at timestamptz not null default now(),
  unique (property_id,name),
  unique (organization_id,id),
  foreign key (organization_id,property_id) references public.properties(organization_id,id) on delete restrict
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  floor_id uuid not null,
  room_number text not null,
  room_type text,
  default_monthly_rent numeric(12,2) not null default 0 check (default_monthly_rent >= 0),
  default_deposit numeric(12,2) not null default 0 check (default_deposit >= 0),
  status text not null default 'active' check (status in ('active','maintenance','inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id,room_number),
  unique (organization_id,id),
  foreign key (organization_id,property_id) references public.properties(organization_id,id) on delete restrict,
  foreign key (organization_id,floor_id) references public.floors(organization_id,id) on delete restrict
);

create table public.beds (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  room_id uuid not null,
  bed_number text not null,
  operational_status text not null default 'available' check (operational_status in ('available','maintenance','inactive')),
  created_at timestamptz not null default now(),
  unique (room_id,bed_number),
  unique (organization_id,id),
  foreign key (organization_id,property_id) references public.properties(organization_id,id) on delete restrict,
  foreign key (organization_id,room_id) references public.rooms(organization_id,id) on delete restrict
);

create table public.residents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  full_name text not null,
  phone text not null,
  whatsapp_number text,
  email text,
  permanent_address text,
  emergency_contact_name text,
  emergency_contact_phone text,
  joining_date date not null,
  status text not null default 'active' check (status in ('active','notice_period','checked_out','archived')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id,id),
  foreign key (organization_id,property_id) references public.properties(organization_id,id) on delete restrict,
  constraint complaints_org_id_id_unique unique (organization_id,id)
);

create table public.resident_contacts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  resident_id uuid not null,
  contact_name text not null,
  relationship text,
  phone text not null,
  created_at timestamptz not null default now(),
  foreign key (organization_id,resident_id) references public.residents(organization_id,id) on delete cascade
);

create table public.resident_allocations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  resident_id uuid not null,
  property_id uuid not null,
  room_id uuid not null,
  bed_id uuid not null,
  start_date date not null,
  end_date date,
  monthly_rent numeric(12,2) not null check (monthly_rent >= 0),
  security_deposit_amount numeric(12,2) not null default 0 check (security_deposit_amount >= 0),
  billing_day int not null default 5 check (billing_day between 1 and 28),
  status text not null default 'active' check (status in ('active','completed','cancelled')),
  created_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  unique (organization_id,id),
  foreign key (organization_id,resident_id) references public.residents(organization_id,id) on delete restrict,
  foreign key (organization_id,property_id) references public.properties(organization_id,id) on delete restrict,
  foreign key (organization_id,room_id) references public.rooms(organization_id,id) on delete restrict,
  foreign key (organization_id,bed_id) references public.beds(organization_id,id) on delete restrict
);
create unique index resident_allocations_one_active_bed on public.resident_allocations(bed_id) where status = 'active';
create index resident_allocations_resident_idx on public.resident_allocations(organization_id,resident_id,start_date desc);

create table public.resident_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  resident_id uuid not null,
  document_type text not null check (document_type in ('identity','agreement','photo','other')),
  document_name text not null,
  storage_path text not null,
  mime_type text,
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (organization_id,id),
  foreign key (organization_id,resident_id) references public.residents(organization_id,id) on delete cascade
);

create table public.rent_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid,
  billing_day int not null default 5 check (billing_day between 1 and 28),
  grace_period_days int not null default 0 check (grace_period_days between 0 and 60),
  late_fee_type text not null default 'none' check (late_fee_type in ('none','fixed','percentage')),
  late_fee_amount numeric(12,2) not null default 0 check (late_fee_amount >= 0),
  proration_enabled boolean not null default true,
  reminder_days int[] not null default array[3,0,-1,-5],
  created_at timestamptz not null default now(),
  foreign key (organization_id,property_id) references public.properties(organization_id,id) on delete cascade
);

create table public.rent_invoices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  resident_id uuid not null,
  allocation_id uuid not null,
  invoice_number text not null,
  billing_month date not null check (extract(day from billing_month) = 1),
  issue_date date not null default current_date,
  due_date date not null,
  subtotal numeric(12,2) not null default 0 check (subtotal >= 0),
  discount numeric(12,2) not null default 0 check (discount >= 0),
  total_amount numeric(12,2) not null check (total_amount >= 0),
  status text not null default 'pending' check (status in ('pending','partially_paid','paid','overdue','cancelled')),
  created_at timestamptz not null default now(),
  unique (organization_id,invoice_number),
  unique (organization_id,resident_id,allocation_id,billing_month),
  unique (organization_id,id),
  foreign key (organization_id,resident_id) references public.residents(organization_id,id) on delete restrict,
  foreign key (organization_id,allocation_id) references public.resident_allocations(organization_id,id) on delete restrict
);
create index rent_invoices_due_idx on public.rent_invoices(organization_id,due_date,status);
create index rent_invoices_month_idx on public.rent_invoices(organization_id,billing_month);

create table public.rent_invoice_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  invoice_id uuid not null,
  description text not null,
  quantity numeric(10,2) not null default 1 check (quantity > 0),
  unit_amount numeric(12,2) not null check (unit_amount >= 0),
  total_amount numeric(12,2) not null check (total_amount >= 0),
  foreign key (organization_id,invoice_id) references public.rent_invoices(organization_id,id) on delete restrict
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  resident_id uuid not null,
  receipt_number text not null,
  idempotency_key text not null,
  amount numeric(12,2) not null check (amount > 0),
  payment_method text not null check (payment_method in ('cash','upi','bank_transfer')),
  transaction_reference text,
  payment_date timestamptz not null default now(),
  status text not null default 'confirmed' check (status in ('confirmed','reversed')),
  notes text,
  received_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (organization_id,receipt_number),
  unique (organization_id,idempotency_key),
  unique (organization_id,id),
  foreign key (organization_id,resident_id) references public.residents(organization_id,id) on delete restrict
);
create index payments_resident_date_idx on public.payments(organization_id,resident_id,payment_date desc);

create table public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  payment_id uuid not null,
  invoice_id uuid not null,
  allocated_amount numeric(12,2) not null check (allocated_amount > 0),
  created_at timestamptz not null default now(),
  unique (payment_id,invoice_id),
  foreign key (organization_id,payment_id) references public.payments(organization_id,id) on delete restrict,
  foreign key (organization_id,invoice_id) references public.rent_invoices(organization_id,id) on delete restrict
);

create table public.payment_reversals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  payment_id uuid not null,
  reason text not null,
  reversed_by uuid references public.profiles(id),
  reversed_at timestamptz not null default now(),
  unique (organization_id,payment_id),
  foreign key (organization_id,payment_id) references public.payments(organization_id,id) on delete restrict
);

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  payment_id uuid not null,
  receipt_number text not null,
  storage_path text,
  generated_at timestamptz,
  whatsapp_message_id uuid,
  created_at timestamptz not null default now(),
  unique (organization_id,receipt_number),
  unique (organization_id,payment_id),
  foreign key (organization_id,payment_id) references public.payments(organization_id,id) on delete restrict
);

create table public.security_deposits (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  resident_id uuid not null,
  allocation_id uuid not null,
  agreed_amount numeric(12,2) not null default 0 check (agreed_amount >= 0),
  created_at timestamptz not null default now(),
  unique (organization_id,allocation_id),
  unique (organization_id,id),
  foreign key (organization_id,resident_id) references public.residents(organization_id,id) on delete restrict,
  foreign key (organization_id,allocation_id) references public.resident_allocations(organization_id,id) on delete restrict
);

create table public.deposit_transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  deposit_id uuid not null,
  transaction_type text not null check (transaction_type in ('received','refund','deduction','adjustment')),
  amount numeric(12,2) not null check (amount > 0),
  description text,
  transaction_date timestamptz not null default now(),
  approved_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  foreign key (organization_id,deposit_id) references public.security_deposits(organization_id,id) on delete restrict
);

create table public.leaving_notices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  resident_id uuid not null,
  allocation_id uuid not null,
  informed_date date not null,
  expected_leaving_date date not null,
  reason text,
  notice_status text not null default 'submitted' check (notice_status in ('submitted','approved','withdrawn','completed')),
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (organization_id,id),
  foreign key (organization_id,resident_id) references public.residents(organization_id,id) on delete restrict,
  foreign key (organization_id,allocation_id) references public.resident_allocations(organization_id,id) on delete restrict
);

create table public.resident_checkouts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  resident_id uuid not null,
  allocation_id uuid not null,
  actual_leaving_date date not null,
  pending_rent numeric(12,2) not null default 0 check (pending_rent >= 0),
  deposit_refund numeric(12,2) not null default 0 check (deposit_refund >= 0),
  deductions numeric(12,2) not null default 0 check (deductions >= 0),
  inspection_notes text,
  completed_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (organization_id,allocation_id),
  foreign key (organization_id,resident_id) references public.residents(organization_id,id) on delete restrict,
  foreign key (organization_id,allocation_id) references public.resident_allocations(organization_id,id) on delete restrict
);

create table public.resident_portal_tokens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  resident_id uuid not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (organization_id,resident_id) references public.residents(organization_id,id) on delete cascade
);

create table public.whatsapp_accounts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  phone_number_id text not null unique,
  business_account_id text not null,
  display_phone text,
  connection_status text not null default 'pending' check (connection_status in ('pending','connected','disconnected','error')),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  unique (organization_id,id)
);

create table public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  template_name text not null,
  language_code text not null default 'en',
  category text,
  meta_template_name text,
  approval_status text not null default 'pending' check (approval_status in ('pending','approved','rejected','paused')),
  created_at timestamptz not null default now(),
  unique (organization_id,template_name),
  unique (organization_id,id)
);

create table public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  resident_id uuid,
  phone_number text not null,
  template_id uuid,
  message_type text not null,
  content jsonb not null default '{}'::jsonb,
  provider_message_id text,
  status text not null default 'queued' check (status in ('queued','sending','sent','delivered','read','failed')),
  scheduled_at timestamptz,
  sent_at timestamptz,
  delivered_at timestamptz,
  error_message text,
  created_at timestamptz not null default now(),
  foreign key (organization_id,resident_id) references public.residents(organization_id,id) on delete set null,
  foreign key (organization_id,template_id) references public.whatsapp_templates(organization_id,id) on delete set null
);
create index whatsapp_messages_queue_idx on public.whatsapp_messages(status,scheduled_at) where status in ('queued','failed');

create table public.whatsapp_webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider_event_id text unique,
  provider_message_id text,
  event_type text,
  payload jsonb not null,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.complaints (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  resident_id uuid not null,
  property_id uuid not null,
  title text not null,
  description text,
  category text,
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  assigned_to uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  foreign key (organization_id,resident_id) references public.residents(organization_id,id) on delete restrict,
  foreign key (organization_id,property_id) references public.properties(organization_id,id) on delete restrict,
  constraint complaints_org_id_id_unique unique (organization_id,id)
);

create table public.maintenance_tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  complaint_id uuid,
  title text not null,
  description text,
  status text not null default 'open' check (status in ('open','in_progress','completed','cancelled')),
  assigned_to uuid references public.profiles(id),
  due_date date,
  created_at timestamptz not null default now(),
  foreign key (organization_id,complaint_id) references public.complaints(organization_id,id) on delete set null
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid,
  title text not null,
  message text not null,
  audience text not null default 'all' check (audience in ('all','property','selected','pending_rent')),
  created_by uuid references public.profiles(id),
  scheduled_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (organization_id,property_id) references public.properties(organization_id,id) on delete cascade
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id uuid not null,
  category text not null,
  description text,
  amount numeric(12,2) not null check (amount > 0),
  expense_date date not null,
  payment_method text check (payment_method in ('cash','upi','bank_transfer')),
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  foreign key (organization_id,property_id) references public.properties(organization_id,id) on delete restrict
);

create table public.automation_jobs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  job_type text not null,
  payload jsonb not null,
  idempotency_key text not null unique,
  status text not null default 'queued' check (status in ('queued','processing','completed','failed')),
  attempts int not null default 0,
  max_attempts int not null default 5,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index automation_jobs_ready_idx on public.automation_jobs(next_attempt_at) where status in ('queued','failed');

create table public.system_notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  title text not null,
  message text,
  notification_type text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  old_values jsonb,
  new_values jsonb,
  created_at timestamptz not null default now()
);
create index activity_logs_org_date_idx on public.activity_logs(organization_id,created_at desc);
