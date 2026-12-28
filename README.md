# Intrahelp

Multi-tenant, white-label PG and hostel management SaaS.

## Locked product decisions

- Initial PG brand: Intrahelp
- Multiple properties per owner organization
- React + TypeScript + Vite frontend
- Supabase PostgreSQL, Auth, RLS, Storage, Edge Functions and Cron
- Manual rent payment recording: cash, UPI and bank transfer
- Official WhatsApp Business Cloud API (tenant-owned WhatsApp account)
- Secure resident web portal
- White-label branding per organization

## Technology

React, TypeScript, Vite, Tailwind CSS v4, React Router, Supabase JS, Recharts and Lucide.

## Local development

```bash
npm install
cp .env.example .env
npm run dev
```

Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env. The browser must never contain a Supabase service-role key or WhatsApp access token.

## Supabase setup

Install the Supabase CLI, then:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

Apply committed migrations in supabase/migrations in timestamp order. Use a separate Supabase project for development/staging and production.

## Current foundation

- Responsive Gokul PG owner dashboard and module routing
- Supabase client configuration
- Multi-tenant PostgreSQL schema for properties, rooms, beds, residents, documents, rent, payments, deposits, leaving notices, WhatsApp, complaints and audit history
- Tenant RLS helpers and private Storage policies
- Organization provisioning, resident onboarding and manual rent payment RPCs
- Edge Function entry points for organization creation, resident onboarding and manual payment

## Important

The frontend currently shows setup states rather than fabricated occupancy or financial values. Authentication screens, operational CRUD screens, receipts, WhatsApp delivery and the resident portal are subsequent development milestones. Do not treat this foundation commit as a production launch.


## Staff login and role setup

The public homepage (`/`) includes a prominent **Staff login** link. Staff sign in at `/login` with the email/password accounts you create in **Supabase Dashboard → Authentication → Users**. After successful role verification, staff are sent to `/dashboard`. Public sign-up and resident login are not provided.

Apply the new migration before deploying the frontend:

```bash
supabase db push
```

### Assign staff roles

Create each user first in Supabase Authentication. Then run the matching SQL in **Supabase Dashboard → SQL Editor**. Replace the sample email, organization name and slug.

**1. Super Admin** — platform-level access record:

```sql
insert into public.system_admins (user_id)
select id from auth.users where email = 'admin@example.com'
on conflict (user_id) do update set is_active = true;
```

**2. Owner** — create the organization and attach the owner account:

```sql
with new_org as (
  insert into public.organizations (name, slug)
  values ('Gokul PG', 'gokul-pg')
  returning id
)
insert into public.organization_members
  (organization_id, user_id, role, status, joined_at)
select new_org.id, auth_user.id, 'owner', 'active', now()
from new_org
cross join auth.users auth_user
where auth_user.email = 'owner@example.com';

insert into public.organization_settings (organization_id)
select id from public.organizations where slug = 'gokul-pg'
on conflict (organization_id) do nothing;
```

**3. Manager** — attach the manager to the correct existing organization:

```sql
insert into public.organization_members
  (organization_id, user_id, role, status, joined_at)
select org.id, auth_user.id, 'manager', 'active', now()
from public.organizations org
cross join auth.users auth_user
where org.slug = 'gokul-pg'
  and auth_user.email = 'manager@example.com'
on conflict (organization_id, user_id)
do update set role = 'manager', status = 'active', joined_at = now();
```

The login page verifies Super Admin membership in `system_admins`, and Owner/Manager access in `organization_members`. Do not assign roles through editable user metadata. The browser cannot create or promote Super Admin accounts. A user without an active staff role will be denied access. Keep the Supabase service-role key private and never add it to frontend environment variables.

Current role-based login and session protection are implemented. The existing operational dashboard modules are still a shared foundation and need their own role-specific features/permissions as those modules are built.


## Super Admin staff provisioning portal

The Super Admin is restricted to one purpose: creating Owner and Manager accounts. Super Admin users are redirected to `/admin/console` and are blocked from the operational dashboards. Owners and Managers continue to use `/login`.

The provisioning form calls the server-side Supabase Edge Function `admin-provision-staff`. The function verifies the caller's active `system_admins` record before using the server-side Auth Admin API:
- Owner: creates an Auth user, organization, organization settings, and active Owner membership.
- Manager: creates an Auth user and active Manager membership in the selected existing organization.
- Email is confirmed at creation time (no verification email is required).
- The function accepts only `owner` and `manager`; it cannot create another Super Admin.

### Deploy the Edge Function

From the repository root, link the Supabase project and deploy the function:

```bash
supabase login
supabase link --project-ref YOUR_SUPABASE_PROJECT_REF
supabase functions deploy admin-provision-staff
```

The function uses Supabase's server-provided `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` environment variables. Never expose the service-role key in Vite variables, GitHub client code, or the browser.

Before using the portal, apply the database migrations and ensure the Super Admin account has an active row in `public.system_admins`. Then sign in at `/admin`; successful Super Admin sign-in opens `/admin/console`.

