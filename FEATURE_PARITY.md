# Feature parity and release checks

The read-only reference is Brownford_University_Portal at `15a575b`. The prior React implementation was `323bec3`. Original names below refer to brownford/src/main/java/com/brownford controllers and services or the corresponding resources/templates role pages. The original models, initializer, scripts and SIS criteria supply additional context. Legacy status describes working behavior, gaps and placeholders separately. Each row lists the implemented replacement, its rule and verification.

| Original and legacy status | Remake and intentional change | Verification |
| --- | --- | --- |
| LoginController and security configuration • working ID login, help only | Security, LoginThrottle, SessionController and Login. ID, username or email, bcrypt, remembered identifier, assisted recovery, revocation and throttling | PortalTests passwordChangesExpireOldSessions, AcademicTests accessAndReset, portal.spec and login component |
| UserManagement and UserIdentifierService • account operations and CSV | People, annual counters and directory views. Separate username and university ID, audited role and cohort transitions, archive instead of deleting history | AcademicTests accessAndReset and filtersAndIsolation, portal.spec creates both identities |
| AllDataInitializer • active seed tied to numeric IDs | V5 and calendar review policy. Verified five programs, five plans, 99 courses, 123 placements, five sections, all 107 placement dependency links. Preserve all five discrepancies and 11 review edges | AcademicTests referenceCatalog, clean non-demo PostgreSQL counts, inspect Curricula |
| ProgramManagement and CurriculumService • program and plan editing, partial version protection | CourseCatalog and Curricula. Program status, units, effective cohort, copy, comparison, activation and retirement, frozen titles, requirements and units | AcademicTests activePlanIsFrozen and draftsArePrivateAndFinalizedGradesLocked, portal.spec |
| CourseService • text fields with multiple prerequisites | Dependencies and plan_rules. Unique graph edges, cycle detection, sequence and concurrent requirements | AcademicTests graphCycleRollsBack, concurrentPermissionAppliesOnlyToReviewPairs and referenceCatalog |
| SectionService • mixed historical occupancy | AcademicCalendar and Sections. Period-specific capacity includes completed registrations. No reassignment of section period | AcademicTests completedStillOccupiesSeat, TransactionTests last-seat race |
| ScheduleController, FacultyAssignmentService, StudentScheduleApiController • section-first assignment, inconsistent conflicts | Timetable, Scheduling, Workload. Multiple meetings, collision detection, controlled instructor removal, calendar and list views | PortalTests scheduleConflictsAreRejected and extraMeetingsAreValidatedAgainstEveryOtherSlot, portal.spec |
| EnrollmentService and student registration • incomplete approval checks | Eligibility validates both transitions. Mandatory load, course requirements, prior results, progression, repeats, transfers and reasoned exceptions | AcademicTests approvalRechecksPrerequisite, requiredAndActiveChecks, failedAttemptsCanRepeat and transferredCreditsAndMultiYearMetrics |
| EnrollmentController and admin enrollment • partial bulk support | EnrollmentService, EnrollmentController and EnrollmentPage. Pending or immediate admission, edits, cancellation, withdrawal, bulk decisions, isolated results and attribution | TransactionTests independentBatchThenCompetingApprovals, PortalTests requestApproveGradeAndAdvance |
| FacultyController and AdminFacultyWorkloadController • class lists and teaching loads | Workload and Teaching. Term-scoped units, contact hours, unique students, administrator review and staff-specific rosters | AcademicTests filtersAndIsolation, portal.spec class membership and XLSX |
| GradeService • numeric average and special marks, no private draft boundary | Grading and Teaching. Draft, submit, release, correction approval and history. Preserve original encoder and reject stale writes | PortalTests specialMarks and onlyAssignedFacultyCanGrade, AcademicTests staleGradesAndDeadlines and draftsArePrivateAndFinalizedGradesLocked, Vitest rating cases |
| StudentGradesApiController • unreliable GPA denominator | Performance and Records. Published weighted and unweighted metrics, credit accounting, progress and standing across multiple years | AcademicTests standing and transferredCreditsAndMultiYearMetrics, portal.spec next-term check |
| AdminController, StudentController, FacultyController • role landing pages | Home and scoped summaries, deadlines, live classes, enrollment queue, personalized progress and notices | Role component tests, portal.spec and accessibility.spec |
| NotificationService • private notices and read workflow | Inbox and Notifications. Unread counts, polling, announcements, deadline scheduler, deletion and paged history | AcademicTests notificationsStayPrivate, portal.spec grade release, accessibility.spec |
| ActivityLogService • basic trail | Registry audit records persist actor, role, category, target, details and reason. Activity log searches and exports | TransactionTests actor assertion and AcademicTests reset secrecy |
| Admin, faculty and student templates • user CSV works, other download controls partially implemented or placeholders | Downloads on authorized records, plans, enrollment, directories, identity cards, grade sheets, teaching loads and registration. No invented signatures | portal.spec PDF, XLSX and CSV, Vitest formula escaping, review print layouts |
| Legacy MySQL models • no upgrade path | backend/migration uses a read-only snapshot, stable links, validation, dry-run rollback and transactional import | test_import.py synthetic success and failure cases. No institutional cutover performed |

## Delivery checklist

- [x] Inspect both repositories, preserve Git history, branding and all three local development skills.
- [x] Restore reference data independently of demonstration accounts and publish reconciliation rules.
- [x] Integrate registrar, faculty and student workflows with scoped APIs, audit and document exports.
- [x] Review responsive screens, use automated accessibility and run full role and negative scenarios.
- [x] Exercise PostgreSQL concurrency, migrations, synthetic imports and rollback.
- [x] Build images and start Compose, check health, restart and restore a backup into an isolated database.
- [x] Provide environment templates, CI, screenshots, role guides, policy explanations and operations runbooks.
- [x] Publish the implementation to the separate destination and check GitHub Actions.

## Operational boundaries

The university must approve discrepancies, credit equivalence, standing thresholds, repeat policy and term dates. Graduation indications are advisory. A production cutover, identity verification, optional email delivery, external hosting, campus-scale load testing and independent human accessibility certification require institutional arrangements. The [operations guide](docs/deployment.md) and [migration guide](docs/migration.md) cover those boundaries.
