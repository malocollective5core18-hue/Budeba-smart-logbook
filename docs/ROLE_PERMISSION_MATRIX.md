# ROLE_PERMISSION_MATRIX.md

## Principle
Permissions must be enforced by Supabase Auth + profile role + RLS/RPC. UI hiding is insufficient.

## Current-state matrix (evidence from `supabase_schema.sql` + JS)

| Capability | Student | Supervisor | Admin | Current enforcement | Verdict |
|---|---:|---:|---:|---|---|
| Sign in / own session | Yes | Yes | Yes | Supabase Auth + `getCurrentUser()` | OK |
| Read own profile | Yes | Yes | Yes | RLS `profiles_select_own` | OK |
| Read all profiles | No (intended) | Yes (current) | Yes | RLS `profiles_select_staff` (`supervisor or admin`) | DEFECTIVE for mission (supervisor too broad) |
| Update own profile | Yes (limited) | Yes (limited) | Yes | RLS `profiles_update_own` blocks role self-escalation | OK baseline |
| Update any profile / role | No | No | Yes | RLS `profiles_admin_update` | PARTIAL (no UI workflow) |
| Create own logbook | Yes | No | No (by client/RLS intent) | client check + RLS `logbook_entries_insert_student_own` | OK |
| Read own logbooks | Yes | Yes (if own) | Yes (if own) | RLS `logbook_entries_select_own` | OK |
| Read all logbooks | No | Yes (current) | Yes | RLS `logbook_entries_select_staff` | DEFECTIVE for mission |
| Read assigned students' logbooks only | N/A | Required | N/A | **Not implemented (no allocations table/RLS)** | MISSING |
| Review/approve/reject logbook | No | Yes (current, any logbook) | Yes | RPC `review_logbook` checks supervisor/admin; no assignment check | DEFECTIVE |
| Edit pending own logbook | Yes | No | No | RLS `logbook_entries_update_own_pending` | OK |
| Correct/resubmit rejected own logbook | Required | No | No | **Not allowed by RLS/schema/workflow** | MISSING |
| Delete pending own logbook | Yes | No | No | RLS `logbook_entries_delete_own_pending` | OK (needs product confirmation) |
| Delete any logbook | No | No | Yes | RLS `logbook_entries_admin_delete` | OK |
| Manage allocations | No | No | Yes (required) | **Missing table/RLS/UI** | MISSING |
| Manage announcements | No | No (read required) | Yes (required) | **Missing** | MISSING |
| View attendance/placement admin data | No | limited required | Yes required | **Missing** | MISSING |

## Target matrix (mission-required)

| Capability | Student | Supervisor | Admin |
|---|---:|---:|---:|
| View own dashboard/logbooks/reports/profile | Yes | Yes | Yes |
| View other students' records | No | No (except assigned) | Yes (institutional) |
| View assigned student profiles/logbooks/progress | No | Yes | Yes |
| Review assigned students' submissions | No | Yes | Optional/controlled (design choice) |
| Review unassigned students' submissions | No | No | No unless explicitly acting as admin workflow |
| Submit logbook | Yes | No | No |
| Correct/resubmit rejected logbook (with history) | Yes | No | No |
| Assign/reassign supervisors | No | No | Yes |
| Manage roles/account status | No | No | Yes |
| View/manage announcements | Read | Read | Create/manage |
| View audit logs | No | No | Yes |

## Required enforcement changes
1. Add `supervisor_student_assignments` (or equivalent) with active flag/date/audit fields.
2. Replace broad supervisor staff-read RLS with assignment-scoped policies for logbooks/profiles.
3. Update `review_logbook` RPC to verify assignment for supervisor role (admins explicitly defined).
4. Add resubmission RPC/table/history preserving prior reviews/comments.
5. Add admin-only RPCs/policies for role/status changes and allocations with audit trail.
6. Keep student self-update from escalating role.
