# Brownford University Portal

A Spring Boot and React application for course registration, academic records and faculty grading.

![Sign-in with the original Brownford campus at sunset](frontend/docs/login.jpg)

## Run the demo

Install Docker with Compose v2. From the repository root, run

```sh
docker compose --env-file .env.example up --build -d --wait
```

Open [localhost:3000](http://localhost:3000). The first build downloads the JDK, Node, Nginx and PostgreSQL images. Set `PORT` to use another port. Stop with `docker compose --env-file .env.example down`. The named database volume persists.

The demo uses fictional records. All four sign-ins below use `Brownford!26`. These credentials are public. **Keep the demo isolated from real student data.**

| Sign-in | What to try |
| --- | --- |
| `student` | Check a weekly timetable, midterm grade, enrollment history and notifications. |
| `newstudent` | Request enrollment in CS-1A and select courses. |
| `admin` | Review the request under Enrollments. Manage people, courses, curricula, schedules, student records, workloads and announcements. |
| `faculty` | Open the CS101 class list, then publish a midterm and finals mark on the grading sheet. |

Sign back in as the student to see the grade and notification. Use the refresh button to fetch changes made in another session.

![Student overview with class times and notifications](frontend/docs/dashboard.jpg)

[Phone sign-in](frontend/docs/phone.jpg) · [Phone dashboard](frontend/docs/phoneDash.jpg) · [Visual decisions](DESIGN.md)

## Local development

Use JDK 21 and Node 24. The Maven wrapper and npm lockfile are included. Start the two applications in separate terminals.

```sh
cd backend
PORTAL_DEMO=true ./mvnw spring-boot:run
```

```sh
cd frontend
npm ci
npm run dev
```

On Windows, set `$env:PORTAL_DEMO = "true"` in PowerShell and run `.\mvnw.cmd spring-boot:run`. Vite serves port 3000 and proxies `/api` to 8090. Local development defaults to a persistent H2 file under `backend/data-local`. Compose uses PostgreSQL 17 with the same Flyway migrations. Use separate databases for demo and non-demo runs.

## Verify changes

- In `backend`, run `./mvnw verify` for the Spring integration suite. It uses an isolated in-memory database.
- In `frontend`, run `npm ci` and `npm run build` to type-check and build the production bundle.
- With a disposable demo running, use `npx playwright install chromium` then `npm test` in `frontend`. Set `CHROMIUM` to an existing browser executable if needed. Set `PORTAL_URL` to test a different origin. Tests create a student, enrollment and grade. They include automated accessibility checks on sign-in and the student dashboard.

## Architecture

- **backend** contains the Spring Boot REST API, Spring Security session handling, JDBC queries, transactions and Flyway migrations. The browser gets a CSRF token from `GET /api/session` and sends it on writes. Passwords use BCrypt. Changes to passwords and account status invalidate earlier sessions.
- **frontend** contains React, TypeScript, Vite, locally hosted fonts and the original campus and identity assets with WebP variants. Nginx serves the production build and proxies API requests on the same origin. Only the web service exposes a host port in Compose.
- **Academic records** link a program to a curriculum, a study plan and a section for a particular term. Each class assignment connects a section, course and instructor. Extra meetings support classes with multiple weekly sessions. Scheduling checks instructor, section and room overlaps.
- **Enrollment** verifies eligibility, capacity, term order and course dependencies. Approval checks capacity again. A database lock serializes enrollment and catalog writes. A student can advance once every enrolled course has a final result.
- **Grading** restricts access to assigned instructors. Numeric midterm and finals marks have equal weight. The portal preserves INC and DRP and excludes them from the unit-weighted average. Grade publication and enrollment decisions update the recipient’s inbox in the same transaction.

## Start a separate non-demo instance

Use a fresh database. Changing the demo flag on a seeded database leaves its demo accounts in place. Create an untracked `.env` with a new random `DB_PASSWORD`, `PORTAL_DEMO=false`, and a unique `ADMIN_PASSWORD` of at least 12 characters. Use a distinct Compose project name and available host port.

```sh
docker compose -p brownford-live --env-file .env up -d --build --wait
```

On first startup the application creates the `admin` account. Change its password, remove the bootstrap password from the deployment configuration and recreate the backend. Configure HTTPS and `COOKIE_SECURE=true` before any public use. Keep secrets outside Git. Set up backups, access monitoring and sign-in rate limits at the deployment boundary. Sessions are local to the backend process.

This is a new schema. No previous user credentials, database dumps or student records are included. Importing legacy records requires a separately validated data mapping. The current workspace endpoint returns role-scoped collections together, so test expected enrollment volume before a campus-wide rollout.

## Project skills

Codex discovers the checked-in skills under `.agents/skills` when it opens this repository. Python 3 runs the UI UX Pro Max search tool. Impeccable’s launcher can download its checksum-verified engine on first use and needs network access or an existing engine for those commands. Each skill includes its upstream license.

| Skill | Source revision |
| --- | --- |
| Frontend Design | [anthropics/skills](https://github.com/anthropics/skills/tree/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/frontend-design) |
| UI UX Pro Max | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/0bf07719b412086693192540fadcb6a25da4cea3/.claude/skills/ui-ux-pro-max) |
| Impeccable | [pbakaus/impeccable](https://github.com/pbakaus/impeccable/tree/637e3adaa1adc72a38bbb80c82e1f200f239ceec/.agents/skills/impeccable) |
