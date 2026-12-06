# Unlocly database

Unlocly uses a dedicated Supabase project, isolated from all other projects.

- Supabase project ref: `ezhfzllmmahcuyyysgzh`
- Region: `eu-west-1`
- Initial schema: [unlocly-foundation-v1.sql](./unlocly-foundation-v1.sql)

## Security model

- RLS is enabled on every public table.
- The public catalog exposes only active categories, active services, enabled payment methods, and current promotions.
- Customer records are scoped to `auth.uid()`.
- Provider configuration, site settings, audit logs, wallet writes, and order-status changes are not writable from browser clients.
- Privileged operations must be implemented in trusted server-side functions that verify the caller and enforce owner/staff permissions.
- Never put a Supabase service-role or secret key in browser code.

## Important product boundary

The platform is designed for authorized device diagnostics, repair, official account-recovery guidance, carrier eligibility checks, and software support. It must not offer bypasses of anti-theft locks or access controls.

## Catalog organization

- `20261206-unlocly-safe-catalog-moves.sql` adds an audited, atomic owner RPC for moving individual services, bulk-selected services, and complete category branches.
- Category nesting uses the existing `service_categories.parent_id` hierarchy; this migration does not recreate or reset category data.
- Apply this migration only to the dedicated development/staging Supabase database after confirming it is isolated from production. It has been committed to the Git `development` branch but has not been applied to the connected Supabase project.

## Deployment

The database is separate from the static Cloudflare Pages deployment. Only the Supabase publishable key may be used in browser code. Keep all privileged keys in server-side secrets.
