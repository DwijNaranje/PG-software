# Gokul PG

Multi-tenant, white-label PG and hostel management SaaS.

## Product decisions

- Initial tenant/brand: Gokul PG
- Multi-property per organization
- React + TypeScript + Vite frontend
- Supabase PostgreSQL, Auth, RLS, Storage, Edge Functions and Cron
- Manual payment recording (cash, UPI, bank transfer)
- Official WhatsApp Business Cloud API
- Secure resident web portal
- White-label organization branding

## Repository status

This repository is initialized with the architecture and database foundation. Application modules are being built incrementally. No production Supabase credentials or WhatsApp secrets belong in this repository.

## Local development

The frontend scaffold and Supabase CLI workflow will be added in subsequent commits.

## Database

Apply SQL migrations in `supabase/migrations` in filename order. Never make untracked production schema changes in the Supabase dashboard.

## Security

- All organization-owned data is tenant-scoped.
- RLS is mandatory on tenant data.
- Identity documents must live in private Storage buckets.
- Financial writes must use transactional backend functions.
- The Supabase service-role key must never be exposed to the browser.
