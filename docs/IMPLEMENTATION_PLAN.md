# IMPLEMENTATION_PLAN.md

## Baseline
- Baseline commit: `4e02feb496f3e1e898523f7bd700178c2be5d7a8`
- Working branch: `work/role-dashboard-upgrade`
- Constraint: no live Supabase DB access in this environment; no test runner; static frontend only.

## Prioritized stages

### Stage A — Audit & safety artifacts (this pass)
- Create required docs with evidence.
- Record exact baseline and gaps.
- No behavior change.

### Stage B — Critical security/schema design (migration-first)
- Add versioned SQL migrations for:
  - institutional reference tables + profile extensions.
  - supervisor-student allocations + assignment-scoped RLS + review RPC assignment check.
  - resubmission/review history.
  - announcements/audit logs.
- Keep migrations additive.

### Stage C — Supervisor scope enforcement in app
- Update data access to use assignment-aware queries/RPCs.
- Filter supervisor dashboards/reports to assigned students only.
- Show explicit empty/error states when no assignments/migration missing.

### Stage D — Student correction/resubmission
- Add rejected-entry correction UI/workflow.
- Use RPC that preserves review history and resets to Pending.
- Prevent editing approved entries.

### Stage E — Admin management
- Add admin role/status management UI using existing admin profile update RLS (no service-role secrets).
- Add allocation management UI (assign/reassign/deactivate) backed by new table/RPC.
- Add announcements admin UI; read-only announcement views for student/supervisor.
- Clearly mark account provisioning as Supabase Auth Admin/API limitation.

### Stage F — Verification
- Run static checks (`git diff`, script/syntax/structure checks, link/reference checks).
- Document tests not runnable (no live DB/test framework).
- Produce final readiness report with NO-GO/CONDITIONAL verdict.

## Risks
- Tightening RLS without applying migrations/creating allocations will block supervisor workflows.
- Client-only app cannot safely perform Auth user provisioning/deactivation at auth layer.
- Without live DB, migrations and RLS are code-reviewed but not executed.
