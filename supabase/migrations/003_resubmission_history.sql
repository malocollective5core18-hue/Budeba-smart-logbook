-- 003_resubmission_history.sql
-- Preserve review history and allow student correction/resubmission of rejected entries.

begin;

create table if not exists public.logbook_review_events (
  id uuid primary key default gen_random_uuid(),
  logbook_entry_id uuid not null references public.logbook_entries(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  reviewer_id uuid references public.profiles(id) on delete set null,
  decision public.logbook_status not null check (decision in ('Approved','Rejected')),
  comment text,
  decided_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists logbook_review_events_entry_idx on public.logbook_review_events(logbook_entry_id, decided_at desc);
create index if not exists logbook_review_events_student_idx on public.logbook_review_events(student_id, decided_at desc);

alter table public.logbook_review_events enable row level security;
DROP POLICY IF EXISTS "review_events_select_own_student" ON public.logbook_review_events;
CREATE POLICY "review_events_select_own_student" ON public.logbook_review_events FOR SELECT TO authenticated USING (student_id = auth.uid());
DROP POLICY IF EXISTS "review_events_select_admin" ON public.logbook_review_events;
CREATE POLICY "review_events_select_admin" ON public.logbook_review_events FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "review_events_select_assigned_supervisor" ON public.logbook_review_events;
CREATE POLICY "review_events_select_assigned_supervisor" ON public.logbook_review_events FOR SELECT TO authenticated USING (public.is_assigned_supervisor(student_id));

-- Modify review_logbook to log event before returning (recreate safely).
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

  insert into public.logbook_review_events(logbook_entry_id, student_id, reviewer_id, decision, comment, decided_at)
  values (updated_row.id, updated_row.user_id, reviewer, new_status, nullif(trim(coalesce(new_comment,'')),''), updated_row.reviewed_at);

  return updated_row;
end;
$$;

-- Student resubmission RPC: only owner, only rejected entries. Preserves review history in events table.
create or replace function public.resubmit_logbook_entry(
  entry_id uuid,
  new_entry_date date,
  new_location text,
  new_activities text,
  new_problem text default null,
  new_solution text default null,
  new_photo_name text default null,
  new_photo_url text default null,
  new_cloudinary_public_id text default null
)
returns public.logbook_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
  updated_row public.logbook_entries;
begin
  uid := auth.uid();
  if uid is null then raise exception 'Authentication required.'; end if;
  if public.current_user_role() <> 'student' then raise exception 'Only students can resubmit logbook entries.'; end if;
  if coalesce(trim(new_activities),'') = '' then raise exception 'Activities are required.'; end if;
  if new_entry_date is null then raise exception 'Date is required.'; end if;

  update public.logbook_entries
  set entry_date = new_entry_date,
      location = nullif(trim(coalesce(new_location,'')), ''),
      activities = trim(new_activities),
      problem = nullif(trim(coalesce(new_problem,'')), ''),
      solution = nullif(trim(coalesce(new_solution,'')), ''),
      photo_name = coalesce(nullif(trim(coalesce(new_photo_name,'')), ''), photo_name),
      photo_url = coalesce(nullif(trim(coalesce(new_photo_url,'')), ''), photo_url),
      cloudinary_public_id = coalesce(nullif(trim(coalesce(new_cloudinary_public_id,'')), ''), cloudinary_public_id),
      status = 'Pending',
      reviewer_comment = null,
      reviewed_by = null,
      reviewed_at = null,
      updated_at = now()
  where id = entry_id
    and user_id = uid
    and status = 'Rejected'
  returning * into updated_row;

  if updated_row.id is null then
    raise exception 'Rejected logbook entry not found for this student.';
  end if;

  return updated_row;
end;
$$;

grant execute on function public.resubmit_logbook_entry(uuid,date,text,text,text,text,text,text,text) to authenticated;
grant select on public.logbook_review_events to authenticated;

commit;
