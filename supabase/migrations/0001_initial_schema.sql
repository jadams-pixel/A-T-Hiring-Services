-- A&T Hiring Services: secure cloud storage and public request intake
-- Run this migration in Supabase SQL Editor or with Supabase CLI.

create table if not exists public.app_data (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.public_requests (
  id text primary key,
  kind text not null check (kind in ('order','quote')),
  payload jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.app_data enable row level security;
alter table public.public_requests enable row level security;

-- The owner email must match config.js > AT_OWNER_EMAIL.
create or replace function public.is_at_owner()
returns boolean
language sql
stable
as $$
  select coalesce((auth.jwt() ->> 'email') = 'owner@athiringservices.co.za', false);
$$;

drop policy if exists "Public can read storefront data" on public.app_data;
create policy "Public can read storefront data"
on public.app_data for select
to anon, authenticated
using (key in ('products','runner_colours','cms'));

drop policy if exists "Owner reads all app data" on public.app_data;
create policy "Owner reads all app data"
on public.app_data for select
to authenticated
using (public.is_at_owner());

drop policy if exists "Owner inserts app data" on public.app_data;
create policy "Owner inserts app data"
on public.app_data for insert
to authenticated
with check (public.is_at_owner());

drop policy if exists "Owner updates app data" on public.app_data;
create policy "Owner updates app data"
on public.app_data for update
to authenticated
using (public.is_at_owner())
with check (public.is_at_owner());

drop policy if exists "Owner reads public requests" on public.public_requests;
create policy "Owner reads public requests"
on public.public_requests for select
to authenticated
using (public.is_at_owner());

drop policy if exists "Owner updates public requests" on public.public_requests;
create policy "Owner updates public requests"
on public.public_requests for update
to authenticated
using (public.is_at_owner())
with check (public.is_at_owner());

drop policy if exists "Owner deletes public requests" on public.public_requests;
create policy "Owner deletes public requests"
on public.public_requests for delete
to authenticated
using (public.is_at_owner());

grant select on public.app_data to anon, authenticated;
grant insert, update, select on public.app_data to authenticated;
grant select, update, delete on public.public_requests to authenticated;
