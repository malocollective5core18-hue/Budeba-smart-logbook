# ROLE_DASHBOARD_AUDIT.md

## Baseline (read-only audit start)
- Repository: `https://github.com/malocollective5core18-hue/Budeba-smart-logbook.git`
- Audited baseline commit: `4e02feb496f3e1e898523f7bd700178c2be5d7a8` (`main`)
- Working branch for controlled implementation: `work/role-dashboard-upgrade`
- Audit date: 2026-03-13 (local environment)
- Stack: static HTML/CSS/vanilla JS ES modules + Supabase Auth/Postgres/RLS/RPC + Cloudinary unsigned upload
- No package/test/build manifests found (`package.json`/test runners absent). No deployment config found.

## Method / evidence
- Inspected all HTML/JS/CSS/SQL files in repo.
- Checked sidebar links against actual pages/scripts.
- Checked JS actions against `logbook_service.js` and `supabase_schema.sql` RLS/RPC.
- Classified by code evidence (not visual presence only). Runtime DB behavior not executable here (no Supabase credentials/runtime).

## Role sidebar inventory

### Admin (`admin_dashboard.html` + `admin.js`)
| Sidebar item | Target | Real implementation | Data/action | Classification | Evidence |
|---|---|---|---|---|---|
| Overview | In-page panel (`data-tab="dashboard"`) | Yes | Loads profiles + all logbooks + stats; renders counts/role breakdown/recent users | IMPLEMENTED BUT DEFECTIVE | `admin_dashboard.html` nav/buttons; `admin.js` loads `getProfiles/getAllLogbooks/fetchLogbookStats`; stats are real queries but "Active" badge is hardcoded (`admin.js:33-35,50`) and some requested institutional metrics (departments/programmes/academic year progress) not supported by schema |
| All Users | In-page panel (`users`) | Yes | Search/filter/export CSV over profiles | IMPLEMENTED BUT DEFECTIVE | `admin.js` filter + CSV export; no create/provision/deactivate/role-change action; role changes only manual SQL per schema comment |
| Students | In-page panel (`students`) | Partial | Filters profiles by role=student | PARTIALLY IMPLEMENTED | Shows name/email/reg no/status only; no profile details, department/programme/year/placement/assignment/progress drilldown |
| Supervisors | In-page panel (`supervisors`) | Partial | Filters profiles by role=supervisor | PARTIALLY IMPLEMENTED | Shows basic fields only; no workload/assigned students/review activity/performance |
| System Data | In-page panel (`system`) | Partial | Shows counts/latest logbook date | PARTIALLY IMPLEMENTED | Real counts but no health checks/audit logs/config/admin events; limited to existing schema |
| Logout | `#logoutBtn` | Yes | Signs out and redirects to login | IMPLEMENTED AND VERIFIED (code evidence) | `admin.js:58-63` |

### Supervisor (`supervisor_dashboard.html`, `supervisor_logbooks.html`, `review.html`, `supervisor_reports.html`)
| Sidebar item | Target | Real implementation | Data/action | Classification | Evidence |
|---|---|---|---|---|---|
| Review Queue | `supervisor_dashboard.html` | Yes | Loads pending + all logbooks, computes queue/stats | IMPLEMENTED BUT DEFECTIVE (security scope) | `supervisor_dashboard.js` uses `getPendingLogbooks()/getAllLogbooks()` (all entries, no assignment filter); RLS `logbook_entries_select_staff` allows all staff to read all entries |
| Pending Reviews | `supervisor_logbooks.html?filter=pending` | Yes | Lists pending entries | IMPLEMENTED BUT DEFECTIVE (security scope) | `supervisor_logbooks.html` loads all pending entries; no assigned-student scope |
| My Reviews | `supervisor_logbooks.html?filter=reviewed` | Yes | Filters entries reviewed by current user | IMPLEMENTED BUT DEFECTIVE | Depends on `reviewedBy` mapping (fixed in code) but still includes reviews across any student because source query is all logbooks; no assignment scope |
| All Student Logbooks | `supervisor_logbooks.html?filter=all` | Yes | Lists all logbooks | MISSING SECURITY DEFECT / NOT ROLE-APPROPRIATE | Supervisor can see all students' logbooks; conflicts with "assigned students only" requirement |
| Evaluation Reports | `supervisor_reports.html` | Yes | Date-filtered aggregate report over all logbooks | IMPLEMENTED BUT DEFECTIVE (security scope) | `supervisor_reports.js` uses `getAllLogbooks()` and reports global totals |
| Logout | `#logoutBtn` | Yes | Signs out | IMPLEMENTED AND VERIFIED (code evidence) | all supervisor pages/scripts |

### Student (`student_dashboard.html`, `my_logbooks.html`, `add_logbook_page.html`, `my_status.html`, `student_report.html`)
| Sidebar item | Target | Real implementation | Data/action | Classification | Evidence |
|---|---|---|---|---|---|
| My Workspace | `student_dashboard.html` | Yes | Loads own logbooks/stats/progress | IMPLEMENTED AND VERIFIED (code evidence) | `student_dashboard.js` uses `getMyLogbooks(user.id)` |
| My Logbooks | `my_logbooks.html` | Yes | Lists own logbooks, filter by status | IMPLEMENTED AND VERIFIED (code evidence) | `getMyLogbooks(user.id)` |
| Add Logbook | `add_logbook_page.html` | Yes | Validates and submits entry + optional photo upload | IMPLEMENTED BUT DEFECTIVE | Real submission exists; duplicate/invalid institutional rules not defined; geolocation/photo upload can fail externally; no draft/save/resubmission linkage |
| My Status | `my_status.html` | Yes | Shows own status counts/details | IMPLEMENTED AND VERIFIED (code evidence) | `getMyLogbooks(user.id)` |
| My Report | `student_report.html` | Yes | Date-filtered personal stats | IMPLEMENTED AND VERIFIED (code evidence) | passes `userId: user.id` to `fetchLogbookStats` |
| Logout | `#logoutBtn` | Yes | Signs out | IMPLEMENTED AND VERIFIED (code evidence) | all student pages/scripts |

## Cross-cutting findings
- **Real role separation exists in UI/routing** (post-fix), but **data authorization is not institutionally complete**.
- **Critical security gap:** supervisors/admins are treated as staff with access to all profiles/logbook entries by RLS (`profiles_select_staff`, `logbook_entries_select_staff`) and UI queries fetch all entries. No student-supervisor allocation model exists.
- **Missing institutional schema:** no departments, programmes, academic years, placements, allocations, announcements, attendance, audit logs, account status. Required by mission but unsupported by current DB.
- **Student correction/resubmission missing:** students can update/delete only pending entries (`logbook_entries_update_own_pending` / delete policy). Rejected entries cannot be corrected/resubmitted; no review history preservation model.
- **Admin management limited:** can view/export users but cannot securely provision auth users from client-only app; no role change UI; no activation/deactivation; no allocations.
- **Legacy/duplicate artifacts:** `dashboard.js`, `reports.js` appear unused by HTML; space-named redirect HTML files exist (`student dashboard.html` etc.). Potential confusion but not primary runtime path.
- **Testing:** no automated tests. Manual/runtime verification against live Supabase not possible in this environment.

## Features requested by mission but not verifiable/implementable as fully working without schema+backend support
- Institutional account provisioning (needs Supabase Admin API/service role or backend) - cannot be safely implemented in browser-only anon-key app.
- Department/programme/academic year/placement/attendance/announcements - schema absent; requires migrations and product decisions.
- Audit logs/system health indicators - partially possible after schema/migrations; external health signals limited.
