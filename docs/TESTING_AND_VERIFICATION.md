# TESTING_AND_VERIFICATION.md

## Executed (local, static)
- Repository cloned and baseline recorded.
- `git status` checked before/after edits.
- JS structural balance check executed for key JS files (brace/paren/bracket scan) — PASS.
- `git diff --stat` / `git diff` reviewed for changed files.
- Manual code inspection of role guards, data queries, schema/RLS/RPC.

## Not executed (environment/runtime limitations)
- No automated test suite exists in repository.
- Node.js not installed; no JS test runner.
- No Python project tests.
- No Supabase project credentials / live DB connection available; SQL migrations not applied.
- No browser/E2E runtime against real Supabase/Auth/Cloudinary.
- No RLS policy integration tests against live Postgres.

## Required runtime verification (blocking for GO)
1. Apply migrations on staging Supabase project.
2. Create test users: admin, supervisor A, supervisor B, student A, student B.
3. Create allocations: supervisor A -> student A only.
4. Verify supervisor A cannot read/review student B by UI and direct API.
5. Verify student A cannot read student B records.
6. Verify student cannot approve/reject or change role.
7. Verify rejected-entry correction/resubmission preserves history.
8. Verify dashboard stats match DB queries.
9. Verify session expiry/missing profile handling.

## Result
- Static verification: PASS (limited).
- Functional/security acceptance: **NOT VERIFIED** (no live DB/runtime). 

## Additional static checks after controlled implementation
- Python structural balance check run on modified JS files (`admin.js`, `logbook_service.js`, `supervisor_dashboard.js`, `review.js`, `supervisor_reports.js`, `student_dashboard.js`, `auth.js`) — PASS.
- `python3` script-based patching used; no Node runtime available for JS execution tests.
- SQL migrations created but **not applied** (no Supabase staging/credentials).

## Changes made in this pass (code/migrations)
- Added additive migration drafts: `supabase/migrations/001_institutional_schema.sql` ... `004_announcements_audit.sql`.
- Added service helpers for allocations/announcements/audit/resubmission/admin role-status updates (`logbook_service.js`).
- Added supervisor UI/service scoping guards (assigned-student filtering / safe fail-closed when allocation lookup fails) in `supervisor_dashboard.js`, `supervisor_logbooks.html`, `supervisor_reports.js`, `review.js`.
- Added admin dashboard panels for Allocations and Announcements (`admin_dashboard.html`, `admin.js`) with migration-aware error states.

## Blocking runtime tests still required
- Apply migrations in staging and verify RLS denies cross-supervisor access.
- Verify allocation CRUD and supervisor scoped views with real accounts.
- Verify resubmission RPC and review history end-to-end.
- Verify announcements visibility by role.
