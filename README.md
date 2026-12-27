# Gokul PG

Multi-tenant, white-label PG and hostel management SaaS.

## Locked product decisions

- Initial PG brand: Gokul PG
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
