-- 002_allocations_and_scope.sql
-- Supervisor-student allocation model + assignment-scoped access.
-- IMPORTANT: apply after reviewing existing data. This tightens supervisor access (intended).

begin;

create table if not exists public.supervisor_student_allocations (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  supervisor_id uuid not null references public.profiles(id) on delete cascade,
  assigned_by uuid references public.profiles(id) on delete set null,
  active boolean not null default true,
  assigned_at timestamptz not null default now(),
  unassigned_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint allocations_distinct_users check (student_id <> supervisor_id)
);

create unique index if not exists allocations_one_active_per_student
  on public.supervisor_student_allocations(student_id)
  where active = true;
create index if not exists allocations_supervisor_idx on public.supervisor_student_allocations(supervisor_id) where active = true;
create index if not exists allocations_student_idx on public.supervisor_student_allocations(student_id) where active = true;

drop trigger if exists set_allocations_updated_at on public.supervisor_student_allocations;
create trigger set_allocations_updated_at before update on public.supervisor_student_allocations for each row execute function public.set_updated_at();

create or replace function public.is_assigned_supervisor(p_student_id uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.supervisor_student_allocations a
    where a.student_id = p_student_id
      and a.supervisor_id = auth.uid()
      and a.active = true
  );
$$;

-- Replace broad staff read policies with assignment-aware policies.
DROP POLICY IF EXISTS "profiles_select_staff" ON public.profiles;
CREATE POLICY "profiles_select_admin" ON public.profiles
FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "profiles_select_assigned_supervisor" ON public.profiles
FOR SELECT TO authenticated
USING (
  exists (
    select 1 from public.supervisor_student_allocations a
    where a.active = true
      and a.supervisor_id = auth.uid()
      and a.student_id = profiles.id
  )
);

DROP POLICY IF EXISTS "logbook_entries_select_staff" ON public.logbook_entries;
CREATE POLICY "logbook_entries_select_admin" ON public.logbook_entries
FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "logbook_entries_select_assigned_supervisor" ON public.logbook_entries
FOR SELECT TO authenticated USING (public.is_assigned_supervisor(user_id));

-- Tighten review RPC: supervisors may review only assigned students; admins retain admin access.
create or replace function public.review_logbook(
  entry_id uuid,
  new_status public.logbook_status,
  new_comment text default null
)
returns public.logbook_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  reviewer uuid;
  entry_owner uuid;
  updated_row public.logbook_entries;
begin
  reviewer := auth.uid();
  if reviewer is null then raise exception 'Authentication required.'; end if;
  if not public.is_supervisor_or_admin() then raise exception 'Only supervisors or admins can review logbooks.'; end if;
  if new_status not in ('Approved', 'Rejected') then raise exception 'Review status must be Approved or Rejected.'; end if;
  if new_status = 'Rejected' and coalesce(trim(new_comment), '') = '' then raise exception 'A comment is required when rejecting a logbook.'; end if;

  select user_id into entry_owner from public.logbook_entries where id = entry_id;
  if entry_owner is null then raise exception 'Logbook entry not found.'; end if;

  if public.current_user_role() = 'supervisor' and not public.is_assigned_supervisor(entry_owner) then
    raise exception 'You are not assigned to this student.';
  end if;

  update public.logbook_entries
  set status = new_status,
      reviewer_comment = nullif(trim(coalesce(new_comment, '')), ''),
      reviewed_by = reviewer,
      reviewed_at = now(),
      updated_at = now()
  where id = entry_id
  returning * into updated_row;

  return updated_row;
end;
$$;

grant select, insert, update, delete on public.supervisor_student_allocations to authenticated;
grant execute on function public.is_assigned_supervisor(uuid) to authenticated;

alter table public.supervisor_student_allocations enable row level security;
DROP POLICY IF EXISTS "allocations_select_admin" ON public.supervisor_student_allocations;
CREATE POLICY "allocations_select_admin" ON public.supervisor_student_allocations FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "allocations_select_supervisor_own" ON public.supervisor_student_allocations;
CREATE POLICY "allocations_select_supervisor_own" ON public.supervisor_student_allocations FOR SELECT TO authenticated USING (supervisor_id = auth.uid());
DROP POLICY IF EXISTS "allocations_select_student_own" ON public.supervisor_student_allocations;
CREATE POLICY "allocations_select_student_own" ON public.supervisor_student_allocations FOR SELECT TO authenticated USING (student_id = auth.uid());
DROP POLICY IF EXISTS "allocations_admin_write" ON public.supervisor_student_allocations;
CREATE POLICY "allocations_admin_write" ON public.supervisor_student_allocations FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

commit;
