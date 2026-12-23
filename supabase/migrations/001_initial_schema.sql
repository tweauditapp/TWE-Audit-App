-- The Work Expert audit app: initial cloud schema.
-- Safe to paste into a brand-new Supabase project's SQL Editor.
-- Re-running this file is safe: tables, indexes, policies and the private
-- audit-photos bucket are created only when they are missing, then policies
-- are replaced.
-- Local IndexedDB remains the source of truth until this project is connected.

create extension if not exists "pgcrypto";

create table if not exists public.centres (
  id text primary key,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.audits (
  id text primary key,
  centre_name text not null,
  audit_date date not null,
  document_number text not null default '',
  auditor_name text not null default '',
  personnel_present text not null default '',
  prepared_for text not null default '',
  audit_type text not null default 'Annual',
  status text not null default 'Draft',
  is_sample boolean not null default false,
  sign_off_names text not null default '',
  section_deduction_overrides jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_responses (
  id text primary key,
  audit_id text not null references public.audits(id) on delete cascade,
  item_number integer not null,
  risk_control text not null default '',
  penalty text not null default '',
  details text not null default '',
  recommendation text not null default '',
  updated_at timestamptz not null default now(),
  unique (audit_id, item_number)
);

create table if not exists public.documentation_items (
  id text primary key,
  audit_id text not null references public.audits(id) on delete cascade,
  category text not null,
  title text not null,
  related_item_numbers integer[] not null default '{}',
  last_date date,
  next_due_date date,
  notes text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.qr_reviews (
  audit_id text primary key references public.audits(id) on delete cascade,
  date_range text not null default '',
  categories jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_photos (
  id text primary key,
  audit_id text not null references public.audits(id) on delete cascade,
  item_number integer not null,
  filename text not null,
  caption text not null default '',
  mime_type text not null default 'image/jpeg',
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.follow_ups (
  id text primary key,
  audit_id text not null unique references public.audits(id) on delete cascade,
  centre_name text not null,
  action_plan_due_date date not null,
  action_plan_status text not null default 'Pending',
  meetings jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists audits_centre_name_idx on public.audits (centre_name);
create index if not exists audit_responses_audit_id_idx on public.audit_responses (audit_id);
create index if not exists documentation_items_audit_id_idx on public.documentation_items (audit_id);
create index if not exists audit_photos_audit_id_idx on public.audit_photos (audit_id);

alter table public.centres enable row level security;
alter table public.audits enable row level security;
alter table public.audit_responses enable row level security;
alter table public.documentation_items enable row level security;
alter table public.qr_reviews enable row level security;
alter table public.audit_photos enable row level security;
alter table public.follow_ups enable row level security;

-- New Supabase projects no longer expose public tables to the Data API
-- unless these grants are present. RLS still decides which rows are visible.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on table public.centres to authenticated, service_role;
grant select, insert, update, delete on table public.audits to authenticated, service_role;
grant select, insert, update, delete on table public.audit_responses to authenticated, service_role;
grant select, insert, update, delete on table public.documentation_items to authenticated, service_role;
grant select, insert, update, delete on table public.qr_reviews to authenticated, service_role;
grant select, insert, update, delete on table public.audit_photos to authenticated, service_role;
grant select, insert, update, delete on table public.follow_ups to authenticated, service_role;

drop policy if exists "Authenticated users can read centres" on public.centres;
drop policy if exists "Authenticated users can write centres" on public.centres;
create policy "Authenticated users can read centres"
  on public.centres for select to authenticated using (true);
create policy "Authenticated users can write centres"
  on public.centres for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated users can read audits" on public.audits;
drop policy if exists "Authenticated users can write audits" on public.audits;
create policy "Authenticated users can read audits"
  on public.audits for select to authenticated using (true);
create policy "Authenticated users can write audits"
  on public.audits for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated users can read audit responses" on public.audit_responses;
drop policy if exists "Authenticated users can write audit responses" on public.audit_responses;
create policy "Authenticated users can read audit responses"
  on public.audit_responses for select to authenticated using (true);
create policy "Authenticated users can write audit responses"
  on public.audit_responses for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated users can read documentation items" on public.documentation_items;
drop policy if exists "Authenticated users can write documentation items" on public.documentation_items;
create policy "Authenticated users can read documentation items"
  on public.documentation_items for select to authenticated using (true);
create policy "Authenticated users can write documentation items"
  on public.documentation_items for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated users can read qr reviews" on public.qr_reviews;
drop policy if exists "Authenticated users can write qr reviews" on public.qr_reviews;
create policy "Authenticated users can read qr reviews"
  on public.qr_reviews for select to authenticated using (true);
create policy "Authenticated users can write qr reviews"
  on public.qr_reviews for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated users can read audit photos" on public.audit_photos;
drop policy if exists "Authenticated users can write audit photos" on public.audit_photos;
create policy "Authenticated users can read audit photos"
  on public.audit_photos for select to authenticated using (true);
create policy "Authenticated users can write audit photos"
  on public.audit_photos for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated users can read follow ups" on public.follow_ups;
drop policy if exists "Authenticated users can write follow ups" on public.follow_ups;
create policy "Authenticated users can read follow ups"
  on public.follow_ups for select to authenticated using (true);
create policy "Authenticated users can write follow ups"
  on public.follow_ups for all to authenticated using (true) with check (true);

-- Private photo bucket. Hosted Supabase projects include the storage schema.
-- If Storage is unavailable, the rest of the schema still applies.
do $$
begin
  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'storage'
      and table_name = 'buckets'
  ) then
    insert into storage.buckets (id, name, public)
    values ('audit-photos', 'audit-photos', false)
    on conflict (id) do update
      set public = false,
          name = excluded.name;
  end if;
end $$;

do $$
begin
  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'storage'
      and table_name = 'objects'
  ) then
    execute 'drop policy if exists "Authenticated users can read audit photo objects" on storage.objects';
    execute 'drop policy if exists "Authenticated users can upload audit photo objects" on storage.objects';
    execute 'drop policy if exists "Authenticated users can update audit photo objects" on storage.objects';
    execute 'drop policy if exists "Authenticated users can delete audit photo objects" on storage.objects';

    execute $policy$
      create policy "Authenticated users can read audit photo objects"
        on storage.objects for select to authenticated
        using (bucket_id = 'audit-photos')
    $policy$;
    execute $policy$
      create policy "Authenticated users can upload audit photo objects"
        on storage.objects for insert to authenticated
        with check (bucket_id = 'audit-photos')
    $policy$;
    execute $policy$
      create policy "Authenticated users can update audit photo objects"
        on storage.objects for update to authenticated
        using (bucket_id = 'audit-photos')
        with check (bucket_id = 'audit-photos')
    $policy$;
    execute $policy$
      create policy "Authenticated users can delete audit photo objects"
        on storage.objects for delete to authenticated
        using (bucket_id = 'audit-photos')
    $policy$;
  end if;
end $$;
