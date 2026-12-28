# Development and deployment setup

## Prerequisites
- Node.js LTS and npm
- Supabase CLI
- A Supabase project for development
- Git

## Frontend
1. Copy .env.example to .env. 
2. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.
3. Run npm install.
4. Run npm run dev.
5. Run npm run typecheck and npm run build before pushing.

Only the publishable/anon key may be exposed in the browser. Never prefix service-role keys, Meta access tokens or webhook secrets with VITE_.

## Database
1. Link the local project with supabase link.
2. Review the SQL migrations.
3. Apply to a disposable development project first using supabase db push.
4. Verify policies and constraints with separate owner, manager and unrelated-user accounts.
5. Only then promote migrations to staging and production.

## Edge Function secrets
Set function environment values with Supabase secrets, not in Git:
- APP_ORIGIN
- Any future Meta app/webhook secrets
- Any tenant WhatsApp credential references or Vault integration keys

SUPABASE_URL and SUPABASE_ANON_KEY are provided by the Supabase Edge Function runtime in hosted environments. Never store service-role keys in frontend .env files.

## WhatsApp
The WhatsApp Cloud API is not enabled by this foundation commit. Before enabling it:
- Configure Meta Business and WhatsApp Business Account.
- Complete tenant-owned number onboarding/Embedded Signup.
- Submit and obtain approval for message templates.
- Verify webhook signatures and persist idempotent delivery events.
- Record resident consent and honor opt-outs.
- Test template sends, delivery statuses, rate limits and failures.

## Production readiness
The current repository foundation must pass SQL migration tests, RLS cross-tenant tests, Edge Function tests and frontend build checks before live resident data is entered.
