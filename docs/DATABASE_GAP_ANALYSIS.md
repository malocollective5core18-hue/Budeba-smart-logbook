# DATABASE_GAP_ANALYSIS.md

## Existing schema (baseline)
Source: `supabase_schema.sql`

### Tables
- `public.profiles`
  - `id uuid PK -> auth.users(id)`
  - `full_name text not null`
  - `registration_number text null`
  - `email text unique`
  - `role user_role not null default 'student'`
  - `created_at`, `updated_at`
- `public.logbook_entries`
  - `id uuid PK`
  - `user_id uuid not null -> profiles(id)`
  - `entry_date date`, `location`, `activities`, `problem`, `solution`
  - `photo_name/url/cloudinary_public_id`
  - `status logbook_status default 'Pending'`
  - `reviewer_comment`, `reviewed_by -> profiles(id)`, `reviewed_at`
  - `created_at`, `updated_at`

### Functions/triggers/RLS
- `set_updated_at` trigger for both tables.
- `handle_new_user()` trigger on `auth.users` insert creates profile as student.
- Helper functions: `current_user_role()`, `is_admin()`, `is_supervisor_or_admin()`.
- RPC: `review_logbook(entry_id, new_status, new_comment)`; checks supervisor/admin, requires rejection comment, sets reviewer/timestamp.
- RLS:
  - profiles: select own; select staff (supervisor/admin) all; insert own; update own but cannot change role; admin update any.
  - logbook_entries: select own; select staff all; insert own pending student; update/delete own pending student; admin delete.

## Gaps vs mission requirements

### Critical security/data-model gaps
1. **No student-supervisor allocation model** (required). Cannot enforce "supervisor sees only assigned students".
2. **Supervisor RLS too broad**: `profiles_select_staff` and `logbook_entries_select_staff` allow any supervisor to read all profiles/logbooks.
3. **`review_logbook` lacks assignment check**: any supervisor can review any entry.
4. **No review history table** for resubmissions; logbook stores only latest review fields.
5. **No correction/resubmission workflow**: RLS blocks updating rejected entries.

### Missing institutional entities
- Departments, programmes, academic years.
- Student placement details (organization, supervisor contact, dates etc.).
- Supervisor profile metadata.
- Student-supervisor assignment history/audit trail.
- Announcements / announcement reads.
- Attendance records (if required).
- Audit logs / system events.
- Account status (active/deactivated) and lifecycle metadata.

### Data integrity / constraints gaps
- No unique constraint preventing duplicate active allocation for same student/supervisor pair/context.
- No constraint linking logbook review to assignment.
- No explicit status/history for resubmitted entries.
- No table for immutable review events.

## Required migrations (proposed)
1. `001_institutional_schema.sql`
   - create `departments`, `programmes`, `academic_years` (minimal normalized reference tables).
   - extend `profiles` with safe nullable fields: `department_id`, `programme_id`, `academic_year_id`, `phone`, `placement_*`, `account_status`, `profile_notes` (all optional, backward compatible).
2. `002_allocations_and_scope.sql`
   - create `supervisor_student_allocations` with `student_id`, `supervisor_id`, `assigned_by`, `active`, timestamps, unique active allocation guard.
   - add assignment-aware helper functions and replace staff-wide logbook/profile select policies with assignment-scoped policies.
   - update `review_logbook` to require active assignment for supervisors.
3. `003_resubmission_history.sql`
   - create `logbook_review_events` (immutable history) and/or `logbook_resubmissions`.
   - add RPC for student correction/resubmission of rejected entries; preserve previous review fields into history; reset status to Pending.
4. `004_announcements_audit.sql`
   - create `announcements`, `announcement_targets/reads` (minimal), `audit_logs`.
   - admin-only write policies; role-appropriate read policies.

## Compatibility/safety notes
- All migrations must be additive and preserve existing `profiles`/`logbook_entries` data.
- Tightening supervisor RLS will change behavior (intended) and requires allocation data for supervisors to work.
- Existing approved entries must remain immutable.
- No production DB reset; no destructive drops.
