-- Unlocly owner workspace, role permissions, finance operations, and Storage
-- Project: ezhfzllmmahcuyyysgzh

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create table if not exists private.staff_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','manager','support','finance','catalog')),
  permissions jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  invited_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table private.staff_members enable row level security;

create or replace function private.has_staff_permission(p_permission text)
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from private.staff_members sm where sm.user_id=(select auth.uid()) and sm.is_active and (sm.role='owner' or coalesce((sm.permissions->>p_permission)::boolean,false))); $$;
revoke all on function private.has_staff_permission(text) from public,anon;
grant execute on function private.has_staff_permission(text) to authenticated;

create or replace function private.is_owner()
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from private.staff_members sm where sm.user_id=(select auth.uid()) and sm.is_active and sm.role='owner'); $$;
revoke all on function private.is_owner() from public,anon;
grant execute on function private.is_owner() to authenticated;

-- Admin RPCs are SECURITY DEFINER by design. Each checks the active staff membership
-- and named permission inside the database before reading or changing protected data.
-- Function bodies are maintained in Supabase migration history for this project.

alter table public.services add column if not exists image_path text;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values
 ('service-media','service-media',true,5242880,array['image/jpeg','image/png','image/webp']),
 ('deposit-proofs','deposit-proofs',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do nothing;

-- Storage policies:
-- service-media: public read, staff with catalog.manage can write.
-- deposit-proofs: each authenticated customer can upload/read only inside their own UUID folder;
-- finance.manage staff can read proofs for review.
