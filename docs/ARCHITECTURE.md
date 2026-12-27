# Gokul PG — implementation architecture

## Product model
One Supabase project serves multiple organizations. Every tenant-owned business row carries organization_id; composite foreign keys prevent cross-tenant relationships. Gokul PG is the first organization, not a hardcoded tenant boundary.

## Frontend
- React + TypeScript + Vite
- Tailwind CSS v4
- React Router
- Recharts and Lucide
- Browser code uses only the Supabase publishable key.

## Backend
- Supabase PostgreSQL is the source of truth.
- Supabase Auth identifies staff users.
- RLS enforces tenant isolation.
- Edge Functions validate requests and call transactional RPCs.
- Private Storage holds identity documents, agreements and receipts.
- Cron/queue workers process rent generation and notifications.

## Financial invariants
1. Currency uses PostgreSQL numeric(12,2).
2. Confirmed payment rows are never deleted.
3. Corrections create reversal records and audit entries.
4. Payment allocation cannot exceed an invoice balance.
5. Every payment write requires an idempotency key.
6. Receipts are generated only after successful payment commit.
7. Rent invoice values are snapshots; later room-rate changes do not rewrite old invoices.

## Occupancy invariants
1. A bed has at most one active allocation (partial unique index).
2. A resident has at most one active allocation.
3. A bed must belong to the room in its allocation.
4. Room occupancy is derived from active allocations.
5. A leaving notice does not free a bed.
6. Checkout completes the allocation and releases the bed.
7. Allocation history is retained for room transfers and resident history.

## WhatsApp
Each tenant connects its own WhatsApp Business Account and phone number. Tokens and app secrets are held in Edge Function secrets, never in frontend-readable database fields. Webhook events are deduplicated and delivery state is stored.

## Resident portal
Portal bearer tokens are random, hashed at rest, expiring and revocable. Sensitive information requires OTP or an authenticated session. Anonymous browsers never receive broad access to resident tables or Storage buckets.

## Current foundation
- Responsive React owner dashboard shell and page routes.
- Supabase client configuration via Vite environment variables.
- PostgreSQL migrations for tenant data, finance, resident history, WhatsApp and operations.
- Tenant RLS helpers, organization provisioning, resident onboarding and payment RPCs.
- Private Storage buckets and tenant-scoped Storage policies.
- Edge Function entry points for organization creation, resident onboarding and manual rent payment.

## Next engineering tasks
- Organization login and onboarding screens, membership invites and granular manager permissions.
- Resident portal token exchange and OTP endpoints.
- Invoice generation, payment reversal, deposit collection/refund and checkout RPCs.
- PDF receipt generation and durable automation worker.
- Meta Embedded Signup, message sending and webhook verification.
- Automated tests for RLS, concurrency and money movement.
