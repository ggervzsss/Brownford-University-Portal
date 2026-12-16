# Working on Brownford

Use JDK 21 and Node 24. Run the backend Maven wrapper from backend and npm from frontend. See README.md for local startup and Playwright test accounts. Use a disposable demo database for tests that write records.

Keep database migrations under backend/src/main/resources/db/migration. Add a new version when changing an applied schema. Enforce role and record ownership on the server. Keep passwords, local database files and environment configuration out of commits.

For frontend work, use the repository skills under .agents/skills. Consult PRODUCT.md and DESIGN.md for audience and visual direction. Test the layout on a narrow phone and a desktop, including keyboard navigation and reduced motion. Keep original images under frontend/public/images and serve optimized copies.

Before submitting changes run the relevant checks from README.md. Note any checks that could not run.

Read FEATURE_PARITY.md and docs/academic-rules.md before altering an academic workflow. Keep checks on both enrollment submission and approval. Review draft privacy and existing cohort snapshots whenever changing grading or the catalog.

Use the local frontend-design brief, run the UI UX Pro Max Python search for relevant workflows and consult Impeccable’s project and craft guidance. Keep managed skill sources and licenses together and record upgrades in the README. Run npm run typecheck, npm run lint, npm run unit and npm run build. Use npm test against a clean disposable demo for browser changes. Verify PostgreSQL changes using the isolated test procedure in docs/testing.md.
