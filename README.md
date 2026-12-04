# Unlocly

Unlocly is the active standalone project. The legacy KRYVON Supabase project is not used by this repository.

## Current architecture

- Static Arabic-first RTL frontend: `index.html` + `app.js`
- Supabase project: `ezhfzllmmahcuyyysgzh`
- Supabase JS SDK: pinned to `@supabase/supabase-js@2.105.0`
- Client configuration uses only the public publishable key. Never place a Supabase secret/service-role key in browser code.
- Database schema and migrations are tracked in `database/`.

## Implemented in development

- Email/password sign-up and sign-in.
- Auth user profile creation trigger.
- Live service catalog loaded from Supabase.
- Customer order creation through an authenticated, SECURITY INVOKER database function.
- Customer can list only their own orders through RLS.
- Only the last four device identifier digits are collected (optional).
- No public owner dashboard or fabricated activity metrics.

## Service scope

The catalog is limited to legitimate diagnostics, repair, official account recovery guidance, carrier/network eligibility checks, software support, and technician consultation. It does not provide bypasses for anti-theft, activation, account, or organizational security controls.

## Database migrations

- `unlocly-foundation-v1.sql`: initial schema, RLS and grants.
- `20261129-unlocly-auth-catalog-order-v1.sql`: auth profile trigger, starter catalog and customer order RPC.

## Deployment safety

All implementation changes are committed to the `development` branch. The `main` branch and public deployment are intentionally unchanged until separately reviewed and approved.

Before production:
1. Configure Supabase Auth Site URL and allowed redirect URLs for the actual Unlocly domain.
2. Verify email confirmation and password recovery flows.
3. Create the owner's account and assign administrative authorization server-side using trusted app metadata; never trust user-editable metadata.
4. Build the owner/admin workspace with server-enforced permissions.
5. Add payment/deposit flows only through trusted server-side logic and verified webhooks.
6. Run end-to-end tests and Supabase security/performance advisors.


## Owner workspace and finance modules

- Private staff membership and permission checks.
- Admin RPCs for staff, services, orders, deposits, customers, payment methods, and wallet adjustments.
- Wallet balances change only after an approved deposit or an authorized finance adjustment.
- Storage buckets: public service media and private deposit proofs.
- Customer deposit requests are created through a server-side function after validating an enabled payment method and proof path.
- Email confirmation and password recovery are wired in the frontend; production redirect URLs and SMTP sender configuration must be verified against the final domain before launch.
- Owner membership is intentionally not auto-claimed. The first owner must be assigned to a verified account through a trusted project-side action after confirming the owner's account email.
