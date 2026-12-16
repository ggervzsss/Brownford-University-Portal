# Brownford University Portal

[![Verify portal](https://github.com/ggervzsss/Brownford-University-Portal/actions/workflows/verify.yml/badge.svg)](https://github.com/ggervzsss/Brownford-University-Portal/actions/workflows/verify.yml)

A student information system for registration, academic planning, schedules, grading and student records. This repository is independent of the original Thymeleaf application.

![Brownford sign-in and the original campus at sunset](frontend/docs/login.jpg)

## Run a local demonstration

Install Docker Engine or Docker Desktop with Compose v2. From the repository root run

```sh
docker compose --env-file .env.example up -d --build --wait --wait-timeout 200
```

Open [localhost:3000](http://localhost:3000). Only the web service binds to the host. Set PORT for an alternate port. Stop with `docker compose --env-file .env.example down`. The named PostgreSQL volume persists across restarts.

The demonstration uses fictional people. All sign-ins below use `Brownford!26`. Keep this database isolated from institutional data.

| Sign-in | Suggested workflow |
| --- | --- |
| newstudent | Review all four required courses in CS-1A and submit an enrollment request |
| admin | Review the student record and approve the request. Open Sections & schedules for assignments or Academic catalog for unit reconciliation |
| faculty | Open CS101, save marks, submit and publish them. This instructor also teaches CS102 |
| F-26-0002 | Grade the other two classes in CS-1A |
| student | Check the schedule, download registration and view released grades |

![Student overview](frontend/docs/dashboard.jpg)

[Mobile sign-in](frontend/docs/phone.jpg) · [Mobile dashboard](frontend/docs/phoneDash.jpg) · [Catalog reconciliation](frontend/docs/catalog.jpg) · [Section planner](frontend/docs/planner.jpg) · [Grading sheet](frontend/docs/grading.jpg)

## Capabilities

- Administrators maintain people, generated university IDs, cohorts, programs, curriculum versions, dependencies, periods, room schedules and faculty assignments. They can process independent batches, record credits and exceptions, review corrections and inspect audit events.
- Faculty see term-specific workloads, meetings, class lists and grade sheets. Submitted grades are locked. Publication and correction are separate audited actions.
- Students see their own records, request enrollment, read decisions, review prior grades, track curriculum progress and download registration, grade and performance reports.
- All roles have a personal notification center, contact details, password changes and sign-out. Downloads are generated from authorized data in PDF, CSV or XLSX format.

## Technology and repository layout

| Directory | Contents |
| --- | --- |
| backend | Java 21, Spring Boot 3.5, Spring Security, JDBC, Bean Validation, Flyway, Actuator, OpenAPI and Maven Wrapper |
| backend/migration | Independent Python migration utility and synthetic fixture |
| frontend | React, strict TypeScript, Vite, React Router, TanStack Query, React Hook Form, Zod, Lucide, local fonts, original PNG and WebP assets |
| docs | Domain rules, schema diagrams, guides and deployment procedures |
| .agents/skills | Versioned Codex design resources |
| .github/workflows | Backend, PostgreSQL, browser and Docker checks |

The backend is a modular monolith. The browser uses role-scoped REST resources with HTTP-only session cookies and CSRF protection. Nginx serves the production frontend and proxies the API. Compose uses PostgreSQL 17. Use the authenticated administrator route `/api/admin/openapi` for the generated API description.

## Local development and checks

Use JDK 21 and Node.js 24. Start the applications in separate terminals.

```sh
cd backend
PORTAL_DEMO=true ./mvnw spring-boot:run
```

```sh
cd frontend
npm ci
npm run dev
```

For Windows PowerShell use `$env:PORTAL_DEMO = "true"` and `.\\mvnw.cmd spring-boot:run`. Vite uses port 3000 and proxies /api to localhost:8090. Local Java development uses a persistent H2 database in backend/data-local by default. Set DB_URL, DB_USER and DB_PASSWORD to use a separate PostgreSQL database.

In backend run `./mvnw verify` to test and package the executable JAR. In frontend run

```sh
npm run typecheck
npm run lint
npm run unit
npm run build
npx playwright install chromium
npm test
```

Playwright requires a running disposable demo. It creates and publishes fictional academic transactions. See [testing](docs/testing.md) for PostgreSQL, migration, browser and accessibility commands.

## Before institutional use

The reference migration restores five programs, 99 courses, five curricula, 123 placements and five initial sections. Demonstration records are separate. Five unit totals disagree and 11 source requirements fall in the same semester. Review [academic policies and reconciliation](docs/academic-rules.md) before rollout. Real student records are not bundled.

Use a fresh project and protected settings based on `.env.production.example`. Set independent secrets, provision HTTPS, verify restoration and remove the bootstrap password after initial setup. Do not convert a demonstration database into production by changing the demo flag. If startup fails inspect `docker compose --env-file .env.example logs --tail 100` locally. Check free ports, database health, the correct volume and required environment variables.

- [Architecture, database and authorization](docs/architecture.md)
- [Administrator, faculty and student guides](docs/guides.md)
- [MySQL import and rollback](docs/migration.md)
- [Linux deployment, backup and recovery](docs/deployment.md)
- [Verification and limitations](docs/testing.md)
- [Legacy workflow evidence and parity](FEATURE_PARITY.md)
- [Product](PRODUCT.md) and [design](DESIGN.md)

## Project skills

Codex discovers the checked-in skills under `.agents/skills` when it opens this repository. Python 3 runs the UI UX Pro Max search tool. Impeccable’s launcher can download its checksum-verified engine on first use and needs network access or an existing engine for those commands. Each skill includes its upstream license.

| Skill | Source revision |
| --- | --- |
| Frontend Design | [anthropics/skills](https://github.com/anthropics/skills/tree/c82f95bc9d46711013adb11f692bcd915f559ce0/skills/frontend-design) |
| UI UX Pro Max | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/0bf07719b412086693192540fadcb6a25da4cea3/.claude/skills/ui-ux-pro-max) |
| Impeccable | [pbakaus/impeccable](https://github.com/pbakaus/impeccable/tree/637e3adaa1adc72a38bbb80c82e1f200f239ceec/.agents/skills/impeccable) |
