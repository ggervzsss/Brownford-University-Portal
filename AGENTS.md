# Working on Brownford

Use JDK 21 and Node 24. Run the backend Maven wrapper from backend and npm from frontend. See README.md for local startup and Playwright test accounts. Use a disposable demo database for tests that write records.

Keep database migrations under backend/src/main/resources/db/migration. Add a new version when changing an applied schema. Enforce role and record ownership on the server. Keep passwords, local database files and environment configuration out of commits.

For frontend work, use the repository skills under .agents/skills. Consult PRODUCT.md and DESIGN.md for audience and visual direction. Test the layout on a narrow phone and a desktop, including keyboard navigation and reduced motion. Keep original images under frontend/public/images and serve optimized copies.

Before submitting changes run the relevant checks from README.md. Note any checks that could not run.
