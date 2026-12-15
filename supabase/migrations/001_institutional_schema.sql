-- 001_institutional_schema.sql
-- Additive/institutional schema extensions for Budeba Smart Logbook.
-- SAFE: additive only. Review before applying to staging/production.

begin;

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.programmes (
  id uuid primary key default gen_random_uuid(),
  department_id uuid references public.departments(id) on delete set null,
  name text not null,
  code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (department_id, name)
);

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  name text not null unique, -- e.g. 2025/2026
  start_date date,
  end_date date,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists department_id uuid references public.departments(id) on delete set null,
  add column if not exists programme_id uuid references public.programmes(id) on delete set null,
  add column if not exists academic_year_id uuid references public.academic_years(id) on delete set null,
  add column if not exists phone text,
  add column if not exists placement_organization text,
  add column if not exists placement_location text,
  add column if not exists placement_start_date date,
  add column if not exists placement_end_date date,
  add column if not exists account_status text not null default 'active',
  add column if not exists profile_notes text;

alter table public.profiles
  drop constraint if exists profiles_account_status_check;
alter table public.profiles
  add constraint profiles_account_status_check check (account_status in ('active','inactive','suspended'));

create index if not exists profiles_department_id_idx on public.profiles(department_id);
create index if not exists profiles_programme_id_idx on public.profiles(programme_id);
create index if not exists profiles_academic_year_id_idx on public.profiles(academic_year_id);
create index if not exists profiles_account_status_idx on public.profiles(account_status);

drop trigger if exists set_departments_updated_at on public.departments;
create trigger set_departments_updated_at before update on public.departments for each row execute function public.set_updated_at();
drop trigger if exists set_programmes_updated_at on public.programmes;
create trigger set_programmes_updated_at before update on public.programmes for each row execute function public.set_updated_at();
drop trigger if exists set_academic_years_updated_at on public.academic_years;
create trigger set_academic_years_updated_at before update on public.academic_years for each row execute function public.set_updated_at();

commit;
