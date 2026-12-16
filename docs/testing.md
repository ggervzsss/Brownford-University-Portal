# Verification

Use disposable databases only. Tests create and edit records. The workflow in .github/workflows/verify.yml repeats these checks on main pushes and pull requests. Dependency review runs on pull requests.

## Server

Use JDK 21. In backend run `./mvnw -B verify`. H2 runs in PostgreSQL compatibility mode. For PostgreSQL create a dedicated empty PostgreSQL 17 database named legacy_test with a portal test role. Supply DB_PASSWORD and set TEST_DB_URL to jdbc:postgresql://localhost:5432/legacy_test. Run `./mvnw -B test`. Confirm the log identifies PostgreSQL. No production configuration should be present. The actual PostgreSQL service supplies vendor-specific DDL, locking and transaction semantics in CI.

- PortalTests covers identity, session expiry, CSRF, permissions, chronological registration, capacity, schedule collisions, special marks and the release path.
- AcademicTests covers reference counts and dependency conflicts, publication, rollback, approval revalidation, repeating 5.00/INC/DRP, transferred credit, multiple years, privacy, role restrictions, notices, admin reset, stale updates and corrections.
- TransactionTests uses independent transactions and two competing requests for one seat. Only one can be approved. The batch assertions verify partial success and the initiating actor.
- Run the [synthetic migration test](migration.md) last on the isolated PostgreSQL target. Committed synthetic imports are intentionally non-repeatable on the same target.

## Browser

In frontend run `npm ci`, `npm run typecheck`, `npm run lint`, `npm run unit` and `npm run build`. The RTL and Vitest suite covers sign-in, permissions, loading, error and empty states, input validation, grade calculation, data tables and formula escaping. Install Chromium with `npx playwright install --with-deps chromium` or set CHROMIUM to a compatible executable.

Start Compose with a fresh project and the demo environment. In frontend run `PORTAL_URL=http://127.0.0.1:3000 npm test`. Use one worker, a clean demo volume and enough free time for the login rate limit between repeated runs. The portal test creates a two-term plan, related courses, section, users, schedule and enrollment through real screens. It verifies approval, class membership, draft, submission, release, next-term progression, administrator review, logout and PDF/XLSX/CSV downloads. Accessibility tests visit the 26 role routes and check document overflow at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 pixels. Axe runs at 375 and 1440. Also inspect keyboard traversal, form feedback, dialogs, long names and the weekly calendar. Automated checks cannot certify complete WCAG conformance.

## Operational acceptance

Confirm healthy services, record registration and published grade counts, restart the project, wait for health and repeat the counts. Follow the backup and restore drill in deployment.md. Test a non-demo first boot with a unique secret and verify that only the bootstrap administrator exists alongside the reference catalog. Review screenshots and course totals before release. Never use the disposable database cleanup procedure against a live project.
