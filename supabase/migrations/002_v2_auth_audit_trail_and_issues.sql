-- The Work Expert audit app v2: invite-only auth profiles, audit trail,
-- archive/lock columns, documentation attachments and issue reports.
-- Safe to paste into the SQL Editor after 001_initial_schema.sql.
-- Re-running this file is safe.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  role text not null default 'auditor' check (role in ('admin', 'auditor')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.audits add column if not exists is_archived boolean not null default false;
alter table public.audits add column if not exists locked_at timestamptz;
alter table public.audits add column if not exists locked_by text;
alter table public.audits add column if not exists created_by_user_id uuid;
alter table public.audits add column if not exists updated_by_user_id uuid;
alter table public.audits add column if not exists created_by_email text not null default '';
alter table public.audits add column if not exists updated_by_email text not null default '';
alter table public.audits add column if not exists created_by_name text not null default '';
alter table public.audits add column if not exists updated_by_name text not null default '';

alter table public.audit_responses add column if not exists details_from_qr boolean not null default false;
alter table public.audit_responses add column if not exists updated_by_user_id uuid;
alter table public.audit_responses add column if not exists updated_by_email text not null default '';
alter table public.audit_responses add column if not exists updated_by_name text not null default '';

alter table public.audit_photos add column if not exists created_by_user_id uuid;
alter table public.audit_photos add column if not exists created_by_email text not null default '';
alter table public.audit_photos add column if not exists created_by_name text not null default '';

create table if not exists public.audit_logs (
  id text primary key,
  audit_id text not null,
  action text not null,
  detail text not null default '',
  reason text not null default '',
  created_at timestamptz not null default now(),
  user_id uuid,
  email text not null default '',
  name text not null default ''
);

create table if not exists public.issue_reports (
  id text primary key,
  category text not null,
  trying_to_do text not null default '',
  happened_instead text not null default '',
  screenshot_path text not null default '',
  route text not null default '',
  centre_name text not null default '',
  audit_id text not null default '',
  item_number integer,
  online boolean not null default true,
  app_version text not null default '',
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  created_by_user_id uuid,
  created_by_email text not null default '',
  created_by_name text not null default ''
);

create table if not exists public.doc_attachments (
  id text primary key,
  audit_id text not null references public.audits(id) on delete cascade,
  documentation_item_id text not null,
  filename text not null,
  mime_type text not null default 'application/octet-stream',
  storage_path text not null,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_audit_id_idx on public.audit_logs (audit_id);
create index if not exists issue_reports_created_at_idx on public.issue_reports (created_at);
create index if not exists doc_attachments_audit_id_idx on public.doc_attachments (audit_id);

alter table public.profiles enable row level security;
alter table public.audit_logs enable row level security;
alter table public.issue_reports enable row level security;
alter table public.doc_attachments enable row level security;

grant usage on schema public to authenticated, service_role;
grant select, insert, update on table public.profiles to authenticated, service_role;
grant select, insert on table public.audit_logs to authenticated, service_role;
grant select, insert on table public.issue_reports to authenticated, service_role;
grant select, insert, update, delete on table public.doc_attachments to authenticated, service_role;

create or replace function public.is_twe_admin()
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.audit_is_locked(target_audit_id text)
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.audits
    where id = target_audit_id
      and (
        locked_at is not null
        or status in ('Completed', 'Exported')
      )
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    'auditor'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

drop policy if exists "Authenticated users can read profiles" on public.profiles;
drop policy if exists "Users can update their own profile name" on public.profiles;
drop policy if exists "Admins can update profiles" on public.profiles;
create policy "Authenticated users can read profiles"
  on public.profiles for select to authenticated using (true);
create policy "Users can update their own profile name"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from public.profiles where id = auth.uid()));
create policy "Admins can update profiles"
  on public.profiles for update to authenticated
  using (public.is_twe_admin())
  with check (public.is_twe_admin());

drop policy if exists "Authenticated users can read audits" on public.audits;
drop policy if exists "Authenticated users can write audits" on public.audits;
drop policy if exists "Authenticated users can insert audits" on public.audits;
drop policy if exists "Authenticated users can update unlocked audits" on public.audits;
drop policy if exists "Authenticated users can delete unlocked audits" on public.audits;
create policy "Authenticated users can read audits"
  on public.audits for select to authenticated using (true);
create policy "Authenticated users can insert audits"
  on public.audits for insert to authenticated with check (true);
create policy "Authenticated users can update unlocked audits"
  on public.audits for update to authenticated
  using (public.is_twe_admin() or locked_at is null and status not in ('Completed', 'Exported'))
  with check (public.is_twe_admin() or locked_at is null or status in ('Completed', 'Exported', 'In Progress', 'Draft'));
create policy "Authenticated users can delete unlocked audits"
  on public.audits for delete to authenticated
  using (
    public.is_twe_admin()
    or (locked_at is null and status in ('Draft', 'In Progress'))
  );

drop policy if exists "Authenticated users can read audit responses" on public.audit_responses;
drop policy if exists "Authenticated users can write audit responses" on public.audit_responses;
create policy "Authenticated users can read audit responses"
  on public.audit_responses for select to authenticated using (true);
create policy "Authenticated users can write audit responses"
  on public.audit_responses for all to authenticated
  using (public.is_twe_admin() or not public.audit_is_locked(audit_id))
  with check (public.is_twe_admin() or not public.audit_is_locked(audit_id));

drop policy if exists "Authenticated users can read documentation items" on public.documentation_items;
drop policy if exists "Authenticated users can write documentation items" on public.documentation_items;
create policy "Authenticated users can read documentation items"
  on public.documentation_items for select to authenticated using (true);
create policy "Authenticated users can write documentation items"
  on public.documentation_items for all to authenticated
  using (public.is_twe_admin() or not public.audit_is_locked(audit_id))
  with check (public.is_twe_admin() or not public.audit_is_locked(audit_id));

drop policy if exists "Authenticated users can read qr reviews" on public.qr_reviews;
drop policy if exists "Authenticated users can write qr reviews" on public.qr_reviews;
create policy "Authenticated users can read qr reviews"
  on public.qr_reviews for select to authenticated using (true);
create policy "Authenticated users can write qr reviews"
  on public.qr_reviews for all to authenticated
  using (public.is_twe_admin() or not public.audit_is_locked(audit_id))
  with check (public.is_twe_admin() or not public.audit_is_locked(audit_id));

drop policy if exists "Authenticated users can read audit photos" on public.audit_photos;
drop policy if exists "Authenticated users can write audit photos" on public.audit_photos;
create policy "Authenticated users can read audit photos"
  on public.audit_photos for select to authenticated using (true);
create policy "Authenticated users can write audit photos"
  on public.audit_photos for all to authenticated
  using (public.is_twe_admin() or not public.audit_is_locked(audit_id))
  with check (public.is_twe_admin() or not public.audit_is_locked(audit_id));

drop policy if exists "Authenticated users can read follow ups" on public.follow_ups;
drop policy if exists "Authenticated users can write follow ups" on public.follow_ups;
create policy "Authenticated users can read follow ups"
  on public.follow_ups for select to authenticated using (true);
create policy "Authenticated users can write follow ups"
  on public.follow_ups for all to authenticated using (true) with check (true);

drop policy if exists "Authenticated users can read audit logs" on public.audit_logs;
drop policy if exists "Authenticated users can insert audit logs" on public.audit_logs;
create policy "Authenticated users can read audit logs"
  on public.audit_logs for select to authenticated using (true);
create policy "Authenticated users can insert audit logs"
  on public.audit_logs for insert to authenticated with check (true);

drop policy if exists "Authenticated users can read issue reports" on public.issue_reports;
drop policy if exists "Authenticated users can insert issue reports" on public.issue_reports;
create policy "Authenticated users can read issue reports"
  on public.issue_reports for select to authenticated using (true);
create policy "Authenticated users can insert issue reports"
  on public.issue_reports for insert to authenticated with check (true);

drop policy if exists "Authenticated users can read doc attachments" on public.doc_attachments;
drop policy if exists "Authenticated users can write doc attachments" on public.doc_attachments;
create policy "Authenticated users can read doc attachments"
  on public.doc_attachments for select to authenticated using (true);
create policy "Authenticated users can write doc attachments"
  on public.doc_attachments for all to authenticated
  using (public.is_twe_admin() or not public.audit_is_locked(audit_id))
  with check (public.is_twe_admin() or not public.audit_is_locked(audit_id));

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'buckets'
  ) then
    insert into storage.buckets (id, name, public)
    values
      ('audit-docs', 'audit-docs', false),
      ('issue-screenshots', 'issue-screenshots', false)
    on conflict (id) do update
      set public = false,
          name = excluded.name;
  end if;
end $$;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'objects'
  ) then
    execute 'drop policy if exists "Authenticated users can read audit doc objects" on storage.objects';
    execute 'drop policy if exists "Authenticated users can upload audit doc objects" on storage.objects';
    execute 'drop policy if exists "Authenticated users can update audit doc objects" on storage.objects';
    execute 'drop policy if exists "Authenticated users can delete audit doc objects" on storage.objects';
    execute 'drop policy if exists "Authenticated users can read issue screenshot objects" on storage.objects';
    execute 'drop policy if exists "Authenticated users can upload issue screenshot objects" on storage.objects';

    execute $policy$
      create policy "Authenticated users can read audit doc objects"
        on storage.objects for select to authenticated
        using (bucket_id = 'audit-docs')
    $policy$;
    execute $policy$
      create policy "Authenticated users can upload audit doc objects"
        on storage.objects for insert to authenticated
        with check (bucket_id = 'audit-docs')
    $policy$;
    execute $policy$
      create policy "Authenticated users can update audit doc objects"
        on storage.objects for update to authenticated
        using (bucket_id = 'audit-docs')
        with check (bucket_id = 'audit-docs')
    $policy$;
    execute $policy$
      create policy "Authenticated users can delete audit doc objects"
        on storage.objects for delete to authenticated
        using (bucket_id = 'audit-docs')
    $policy$;
    execute $policy$
      create policy "Authenticated users can read issue screenshot objects"
        on storage.objects for select to authenticated
        using (bucket_id = 'issue-screenshots')
    $policy$;
    execute $policy$
      create policy "Authenticated users can upload issue screenshot objects"
        on storage.objects for insert to authenticated
        with check (bucket_id = 'issue-screenshots')
    $policy$;
  end if;
end $$;
