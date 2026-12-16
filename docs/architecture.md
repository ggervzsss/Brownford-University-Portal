# System architecture and data model

Brownford is a modular monolith with one deployment boundary for academic writes. A Spring service can change a grade, complete an enrollment, record an event and enqueue a private notice in one transaction. There are no remote service calls in that path.

```mermaid
flowchart LR
  B[React in browser] -->|HTTPS| T[TLS terminator]
  T -->|loopback| W[Nginx plus Vite build]
  W -->|same-origin /api| S[Spring Security]
  S --> A[Feature controllers]
  A --> D[Eligibility, enrollment, academic records and grading]
  A --> C[People, scheduling, catalog and inbox]
  D --> J[Registry / JDBC]
  C --> J
  J --> P[(PostgreSQL 17)]
  F[Flyway at startup] --> P
```

## Code boundaries

Start in `backend/src/main/java/edu/brownford`. Security, session endpoints, error translation, the bootstrap runner and database access live at the application boundary. Domain packages own their request records, SQL projections and validations. Registry binds arguments and uses server-defined names for table, sort and filter fields. The catalog graph lock is independent from per-student and per-section transaction locks. A request to register a batch goes through the service proxy once per student. Each student commits independently.

The React shell in `frontend/src` owns the session, selected period and allowed hash routes. TanStack Query caches by resource and parameters. The server supplies page slices, detail projections and computed academic metrics. Mutation success refreshes identity and invalidates cached reads. Sign-out clears the cache. Large reports explicitly retrieve all matching pages. The inbox refreshes every 30 seconds while visible. Frontend feature modules reuse the controls, table helper and export service in `ui`. Report libraries load on demand.

## Database

```mermaid
erDiagram
  PROGRAMS ||--o{ CURRICULA : publishes
  CURRICULA ||--o{ PLAN : defines
  COURSES ||--o{ PLAN : appears_in
  COURSES ||--o{ DEPENDENCIES : requires
  PLAN ||--o{ PLAN_RULES : freezes
  CURRICULA ||--o{ SECTIONS : offered_as
  TERMS ||--o{ SECTIONS : schedules
  CURRICULA o|--o{ ACCOUNTS : cohort
  ACCOUNTS ||--o{ ENROLLMENTS : requests
  SECTIONS ||--o{ ENROLLMENTS : receives
  ENROLLMENTS ||--o{ REGISTRATIONS : contains
  OFFERINGS ||--o{ REGISTRATIONS : registers
  SECTIONS ||--o{ OFFERINGS : hosts
  ACCOUNTS o|--o{ OFFERINGS : teaches
  OFFERINGS ||--o{ MEETINGS : repeats
  REGISTRATIONS ||--o{ CORRECTIONS : revises
  ACCOUNTS ||--o{ CREDITS : earns
  ACCOUNTS ||--o{ NOTICES : receives
```

Terms have a composite key of starting year and semester. Calendar settings designate one current period and the review policy. Section identity is permanent. A primary meeting lives on the offering, extra meetings reference its ID, and the timetable view combines both. An enrollment records one student's request for a section and its period. Registrations are the selected classes and their grade histories. Enrollment status and grade state are independent. Events store identifiers as values so archival does not erase the trail. Legacy links are the stable source-to-target crosswalk. Annual identifier counters serialize only the relevant prefix and two-digit year.

Flyway V1 and V2 are preserved. V3 resolves vendor-generated legacy check names. V4 converts existing course links to edges, backfills enrollment and grade snapshots and adds period and history records. V5 loads institutional codes, V6 provides the dependency graph lock and V7 adds import tracking and year-specific counters. Backfill cannot recover a former title, instructor or publication timestamp that was already overwritten in a source database. Validate any upgraded instance offline. The schema history is append-only.

## API conventions and security

Use the authenticated administrator endpoint [OpenAPI JSON](/api/admin/openapi) on the running origin for generated request schemas. The session endpoints below include Spring Security filter operations that do not have MVC method definitions.

| Operation | Contract |
| --- | --- |
| GET /api/session | Public CSRF token, authentication boolean and demo flag |
| POST /api/login | Form URL encoded username and password, response 204. Use username, institutional ID or email. Fetch a new CSRF token after login |
| GET /api/me, /api/terms | Own profile and period selectors |
| PUT /api/profile, /api/password | Contact fields and password change |
| POST /api/logout | Invalidate session |
| GET, PUT, DELETE /api/notices | Personal paginated reads. Use an ID or all suffix on writes |
| /api/admin/accounts, /api/admin/catalog/*, /api/admin/terms | People, program, course, curriculum, section, offering and calendar operations |
| /api/admin/enrollments, /api/admin/batch, /api/admin/decisions | Request review, independent batch admission and decisions |
| /api/student/sections, /api/student/options/{section}, /api/student/enrollments | Student-specific available sections, courses and requests |
| /api/faculty/workload, /api/faculty/classes/{id}, /api/faculty/grades | Own teaching assignments and grade sheets |
| /api/student/records, /api/admin/records/{student} | Academic performance and published history |
| /api/admin/events, /api/admin/corrections | Audit and correction review |

Mutating requests include the session cookie and `X-CSRF-TOKEN`. Login is rate limited by instance and by the reverse proxy. Passwords use BCrypt with cost 11. Cookie sessions are HTTP-only, SameSite Lax, idle for at most 30 minutes, secure in production Compose. Every protected request checks active status and session revision. All administrative routes require ADMIN, student routes require STUDENT and faculty routes require FACULTY. Scoped reads and writes also bind the authenticated identity. Avoid exposing the backend directly to the internet.

List results use `items`, `page`, `size` and `total`. Page numbering starts at one, size defaults to 25 and is capped at 150. Use `q`, `sort`, `dir=desc` and domain-specific filters such as `program`, `status`, `academic_year` and `semester`. Workload uses `year` and `semester`. Validation errors use 400 and a field map when available, authentication failures use 401, role and CSRF failures use 403, unavailable or out-of-scope records use 404, and conflicting academic operations use 409. Login throttling returns 429.

PDF, spreadsheet and CSV generation runs in the authenticated browser using the same authorized reads as the corresponding screen. No export endpoint accepts a user ID to impersonate. The download audit records a request, not proof of receipt. CSV and spreadsheet cells starting with formula characters after whitespace are escaped. Downloaded documents are the responsibility of their authorized holder.
