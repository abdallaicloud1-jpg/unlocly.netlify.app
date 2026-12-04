-- Unlocly database foundation v1
-- Project ref: ezhfzllmmahcuyyysgzh
-- This file documents the initial schema applied to the isolated Unlocly Supabase project.
-- Never put service_role or secret API keys in browser code.

create extension if not exists pgcrypto;

create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text, phone text,
 preferred_language text not null default 'ar' check (preferred_language in ('ar','en')),
 account_status text not null default 'active' check (account_status in ('active','suspended','pending')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.service_categories (
 id uuid primary key default gen_random_uuid(), name_ar text not null, name_en text,
 slug text not null unique, description_ar text, description_en text,
 sort_order integer not null default 0, is_active boolean not null default true,
 created_at timestamptz not null default now()
);
create table public.services (
 id uuid primary key default gen_random_uuid(), category_id uuid references public.service_categories(id) on delete set null,
 name_ar text not null, name_en text, slug text not null unique, description_ar text, description_en text,
 price numeric(12,2) check (price is null or price >= 0),
 currency text not null default 'EGP' check (currency in ('EGP','USD','EUR','USDT')),
 estimated_hours integer check (estimated_hours is null or estimated_hours >= 0),
 requirements jsonb not null default '[]'::jsonb,
 service_type text not null default 'repair' check (service_type in ('repair','diagnostics','account_recovery','network_eligibility','software_support','consultation')),
 status text not null default 'draft' check (status in ('draft','active','paused','maintenance')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.orders (
 id uuid primary key default gen_random_uuid(), order_number bigint generated always as identity unique,
 customer_id uuid not null references public.profiles(id) on delete restrict,
 service_id uuid references public.services(id) on delete set null, service_name_snapshot text not null,
 device_brand text, device_model text, device_identifier_last4 text, customer_notes text,
 status text not null default 'pending' check (status in ('pending','confirmed','in_progress','waiting_customer','completed','rejected','cancelled')),
 quoted_amount numeric(12,2) check (quoted_amount is null or quoted_amount >= 0),
 currency text not null default 'EGP' check (currency in ('EGP','USD','EUR','USDT')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.order_events (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 actor_id uuid references public.profiles(id) on delete set null, event_type text not null,
 old_status text, new_status text, note text, created_at timestamptz not null default now()
);
create table public.order_messages (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 sender_id uuid not null references public.profiles(id) on delete restrict,
 message text not null check (length(message) between 1 and 5000), created_at timestamptz not null default now()
);
create table public.wallet_accounts (
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.profiles(id) on delete restrict,
 currency text not null check (currency in ('EGP','USD','EUR','USDT')),
 balance numeric(14,2) not null default 0 check (balance >= 0), updated_at timestamptz not null default now(),
 unique(customer_id,currency)
);
create table public.wallet_transactions (
 id uuid primary key default gen_random_uuid(), wallet_id uuid not null references public.wallet_accounts(id) on delete restrict,
 customer_id uuid not null references public.profiles(id) on delete restrict,
 transaction_type text not null check (transaction_type in ('deposit','withdrawal','order_debit','refund','adjustment')),
 amount numeric(14,2) not null check (amount > 0),
 currency text not null check (currency in ('EGP','USD','EUR','USDT')),
 reference_type text, reference_id uuid, idempotency_key text unique, description text, created_at timestamptz not null default now()
);
create table public.deposit_requests (
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.profiles(id) on delete restrict,
 amount numeric(14,2) not null check (amount > 0), currency text not null check (currency in ('EGP','USD','EUR','USDT')),
 payment_method text not null, proof_path text,
 status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
 reviewed_at timestamptz, created_at timestamptz not null default now()
);
create table public.payment_methods (
 id uuid primary key default gen_random_uuid(), name text not null, instructions text,
 currency text not null check (currency in ('EGP','USD','EUR','USDT')),
 is_enabled boolean not null default false, sort_order integer not null default 0, created_at timestamptz not null default now()
);
create table public.providers (
 id uuid primary key default gen_random_uuid(), name text not null,
 integration_type text not null check (integration_type in ('api','manual')), base_url text,
 is_enabled boolean not null default false, configuration_ref text, created_at timestamptz not null default now()
);
create table public.support_tickets (
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.profiles(id) on delete restrict,
 subject text not null, category text,
 status text not null default 'open' check (status in ('open','in_progress','waiting_customer','closed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.notifications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 title text not null, body text not null, read_at timestamptz, created_at timestamptz not null default now()
);
create table public.reviews (
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.profiles(id) on delete restrict,
 order_id uuid not null unique references public.orders(id) on delete restrict,
 rating integer not null check (rating between 1 and 5), comment text,
 is_published boolean not null default false, created_at timestamptz not null default now()
);
create table public.promotions (
 id uuid primary key default gen_random_uuid(), title_ar text not null, title_en text, body_ar text, body_en text,
 image_path text, starts_at timestamptz, ends_at timestamptz,
 is_active boolean not null default false, sort_order integer not null default 0, created_at timestamptz not null default now()
);
create table public.site_settings (
 key text primary key, value jsonb not null default '{}'::jsonb,
 is_public boolean not null default false, updated_at timestamptz not null default now()
);
create table public.audit_logs (
 id uuid primary key default gen_random_uuid(), actor_id uuid references public.profiles(id) on delete set null,
 action text not null, entity_type text not null, entity_id uuid, metadata jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);

create index orders_customer_created_idx on public.orders(customer_id, created_at desc);
create index orders_status_created_idx on public.orders(status, created_at desc);
create index services_category_status_idx on public.services(category_id, status, created_at desc);
create index order_events_order_created_idx on public.order_events(order_id, created_at);
create index order_messages_order_created_idx on public.order_messages(order_id, created_at);
create index wallet_transactions_customer_created_idx on public.wallet_transactions(customer_id, created_at desc);
create index notifications_user_created_idx on public.notifications(user_id, created_at desc);
create index support_tickets_customer_created_idx on public.support_tickets(customer_id, created_at desc);
create index audit_logs_actor_created_idx on public.audit_logs(actor_id, created_at desc);
create index deposit_requests_customer_created_idx on public.deposit_requests(customer_id, created_at desc);
create index order_events_actor_created_idx on public.order_events(actor_id, created_at desc);
create index order_messages_sender_created_idx on public.order_messages(sender_id, created_at desc);
create index orders_service_id_idx on public.orders(service_id);
create index reviews_customer_created_idx on public.reviews(customer_id, created_at desc);
create index wallet_transactions_wallet_created_idx on public.wallet_transactions(wallet_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.service_categories enable row level security;
alter table public.services enable row level security;
alter table public.orders enable row level security;
alter table public.order_events enable row level security;
alter table public.order_messages enable row level security;
alter table public.wallet_accounts enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.deposit_requests enable row level security;
alter table public.payment_methods enable row level security;
alter table public.providers enable row level security;
alter table public.support_tickets enable row level security;
alter table public.notifications enable row level security;
alter table public.reviews enable row level security;
alter table public.promotions enable row level security;
alter table public.site_settings enable row level security;
alter table public.audit_logs enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.service_categories, public.services, public.payment_methods, public.promotions to anon, authenticated;
grant select, insert on public.profiles to authenticated;
grant select, insert on public.orders to authenticated;
grant select, insert on public.order_messages to authenticated;
grant select on public.order_events, public.wallet_accounts, public.wallet_transactions, public.deposit_requests, public.support_tickets, public.notifications, public.reviews to authenticated;

create policy "public reads active categories" on public.service_categories for select to anon, authenticated using (is_active);
create policy "public reads active services" on public.services for select to anon, authenticated using (status = 'active');
create policy "public reads enabled payment methods" on public.payment_methods for select to anon, authenticated using (is_enabled);
create policy "public reads active promotions" on public.promotions for select to anon, authenticated using (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at >= now()));
create policy "customers read own profile" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "customers create own profile" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
create policy "customers read own orders" on public.orders for select to authenticated using ((select auth.uid()) = customer_id);
create policy "customers create own pending orders" on public.orders for insert to authenticated with check ((select auth.uid()) = customer_id and status = 'pending');
create policy "customers read own order events" on public.order_events for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select auth.uid())));
create policy "customers read own order messages" on public.order_messages for select to authenticated using (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select auth.uid())));
create policy "customers send own order messages" on public.order_messages for insert to authenticated with check (sender_id = (select auth.uid()) and exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select auth.uid())));
create policy "customers read own wallet accounts" on public.wallet_accounts for select to authenticated using ((select auth.uid()) = customer_id);
create policy "customers read own wallet transactions" on public.wallet_transactions for select to authenticated using ((select auth.uid()) = customer_id);
create policy "customers read own deposit requests" on public.deposit_requests for select to authenticated using ((select auth.uid()) = customer_id);
create policy "customers create own deposit requests" on public.deposit_requests for insert to authenticated with check ((select auth.uid()) = customer_id and status = 'pending');
create policy "customers read own support tickets" on public.support_tickets for select to authenticated using ((select auth.uid()) = customer_id);
create policy "customers create own support tickets" on public.support_tickets for insert to authenticated with check ((select auth.uid()) = customer_id);
create policy "customers read own notifications" on public.notifications for select to authenticated using ((select auth.uid()) = user_id);
create policy "customers read own reviews" on public.reviews for select to authenticated using ((select auth.uid()) = customer_id);
create policy "customers create own reviews" on public.reviews for insert to authenticated with check ((select auth.uid()) = customer_id and exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select auth.uid()) and o.status = 'completed'));

revoke all on public.providers, public.site_settings, public.audit_logs from anon, authenticated;
