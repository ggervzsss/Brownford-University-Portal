# Brownford workflow inventory

Reference revision `15a575b` of Brownford_University_Portal, compared with remake baseline `323bec3`. Locations below are relative to the original brownford/src/main/java/com/brownford (controllers and services) and resources/templates. The original SIS criteria, data initializer, models, role pages and scripts are evidence of intent. A rendered link alone does not establish working functionality.

| Legacy workflow and evidence | Rule and remake target | Implementation and checks |
|---|---|---|
| LoginController, login and security configuration • functional login, recovery help only | Persistent sessions, identity aliases, assisted reset, account status and session revocation | Partial · Security, PortalTests |
| UserManagement, UserIdentifierService • CRUD and CSV | People directories, generated IDs, cohort assignment, controlled transfers, privacy | Partial · Administration |
| AllDataInitializer • 5 programs, 99 courses, 123 mappings, 5 plans, 5 sections | Restore catalog without legacy credentials. Flag discrepancy and concurrency decisions | Pending |
| ProgramManagement, CurriculumService • versioned plans, incomplete transition safeguards | Lifecycle, copy, compare, immutable published requirements and reconciliation | Pending |
| CourseService • string prerequisites | Normalized graph, multiple requirements, cycle and sequencing checks | Pending |
| SectionService • mixed period occupancy | Period-specific capacity including completed registrations and preserved roster | Pending |
| ScheduleController, FacultyAssignmentService, StudentScheduleApiController • section-first assignment | Term calendar, multiple meetings, collision prevention, controlled reassignment | Partial · PortalTests |
| EnrollmentService and student registration • incomplete approval revalidation | Server checks at request and decision, progress, repeats, transfers and exceptions | Pending |
| EnrollmentController and admin enrollment • partial bulk support | Independent results, pending and direct admission, edits, decisions and reasons | Pending |
| FacultyController, AdminFacultyWorkloadController • workload and class lists | Scoped class rosters, all meetings and period totals | Partial |
| GradeService • numeric average and special marks, no reliable publication boundary | Draft, submit, release, correction, ownership and deadlines | Pending |
| StudentGradesApiController • inconsistent GPA and standing | Central weighted and unweighted metrics, historical snapshots, credit accounting | Pending |
| AdminController, StudentController, FacultyController • role landing pages | Live term-scoped summary, deadlines and shortcuts | Partial |
| NotificationService • personal inbox | Notifications, announcements, read and delete, refresh and links | Partial |
| ActivityLogService • limited trail | Independent attributed log with reasons and export | Partial |
| Admin, faculty and student templates • several placeholder downloads including registration and grades | Branded reports, ID cards and safe structured exports | Pending |
| Legacy MySQL models • no upgrade path | Dry run, validation, identifier mapping, transaction and recovery | Pending |

## Delivery checklist

- [x] Confirm both remotes, source audit, original photographs and local development skills
- [ ] Upgrade schema, restore reference data, reconcile all mismatches
- [ ] Secure, scoped and documented APIs with domain-specific validation
- [ ] Implement and connect all role workflows, reports and specialized directories
- [ ] Responsive and keyboard review, rendered screenshots and accessibility checks
- [ ] Regression suite, PostgreSQL concurrency, migration fixtures, full role journey
- [ ] Compose cold start, restart and persistence, production configuration
- [ ] CI, architecture, runbooks, user guides and assumptions
- [ ] Review final diff, excluded files, publish and verify destination

