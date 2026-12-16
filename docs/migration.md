# Legacy MySQL migration

Use the importer only with authorization to process the source data. The public repository contains synthetic tests and reference curriculum data. It contains no live export. The importer runs outside the application and never contacts the original Git repository.

## Field mapping

The original models use Spring physical naming. Select full rows with snake_case columns from the following tables or supply the same JSON arrays. JSON dates are ISO dates, timestamps are ISO local timestamps or offset timestamps, and foreign keys are numeric. The migration requires all table keys, even when empty.

| Original table | Mapping |
| --- | --- |
| programs | code, name, years, total_units, status → programs |
| courses | course_code, course_title, units and status → courses. Split comma-separated prerequisites and corequisites into dependency edges |
| curriculums | program_id and year_effective → program code plus year, description, status and version target |
| curriculum_courses | curriculum_id and course_id → plan placements, required flag and frozen dependency links |
| sections | section_code, curriculum_id, program_id and max_students plus reviewed period mapping → sections |
| users | username, structured names, email, role, status and last_login → accounts. BCrypt 2a, 2b or 2y cost 10–15 can be preserved |
| students, faculty | user_id → account, student_id or faculty_id → university ID. Copy contact, birth date and gender. Students need cohort mapping |
| faculty_assignment, schedules | section and curriculum course → offering, staff and ordered meeting slots. Confirm section, level and school year |
| enrollments, enrollment_courses | student and selected section → enrollment. Selected course links resolve to the corresponding offerings |
| grades | student, course, school year and semester must identify exactly one registration. Preserve final_grade, original marks, faculty and date_encoded. Treat a nonempty recognized historical result as released |
| notifications | Route only to a single identifiable student or faculty account. Count unrouteable messages. Ignore external legacy target URLs |
| activity_log | Preserve timestamp and action, map username when available. Omit free-form legacy details to avoid importing sensitive text |

The `legacy_links` table preserves source identifiers. Missing profile mappings, duplicate keys, invalid references, incompatible reference collisions, unresolved sequencing, missing meetings, ambiguous grades and over-capacity sections halt the import. Resolve each reported source record and rerun until the dry run succeeds. The importer intentionally stops at the first invalid record and does not guess a target. A source with customized departures from the preloaded 2025 catalog needs reviewed distinct versions or an explicit reconciliation before cutover.

Review the original database's physical schema, status strings, nulls, timezone, name lengths and date formats first. Some legacy rows have no reliable term, section, publication date or cohort. Create a private placements JSON outside the checkout. Keys in sections and students are original numeric primary keys encoded as strings. The example uses synthetic IDs.

```json
{
  "timezone": "Asia/Manila",
  "terms": [{
    "academic_year": 2024, "semester": 1, "begins": "2024-06-01", "finishes": "2024-12-30",
    "opens": "2024-05-01", "closes": "2024-06-15", "grade_due": "2024-12-30", "closed": true
  }],
  "sections": {"42": {"academic_year": 2024, "semester": 1, "level_no": 1}},
  "students": {"3": {"curriculum_id": 10, "admission": 2024}}
}
```

## Rehearsal and cutover

1. Freeze institutional writes and back up both databases with verified restores. Prepare a separate migrated PostgreSQL target with demo disabled. Stop application traffic and scheduled jobs. Resolve bootstrap identity collisions beforehand. Keep the source read-only and retain it through reconciliation.
2. Use Python 3.12 and an isolated environment. Install `python -m pip install -r backend/migration/requirements.txt`. Inject TARGET_DSN through the operator's protected environment. Use a local socket, tunnel or verified TLS. Supply MYSQL_READ_CONFIG as a JSON object of PyMySQL connection options for a read-only account on an InnoDB snapshot. Alternatively, use `--source /private/export.json` with the offline format above. Keep all private files off Git. The utility reads the snapshot into memory. Size the host for the export.
3. Run `python backend/migration/import_legacy.py --placements /private/placements.json`. The default executes all writes and checks in a serializable transaction, then rolls back. Compare source counts, imported mappings, mismatches and disabled accounts. Incompatible hashes or plaintext are discarded and the corresponding accounts remain disabled pending identity verification and administrator reset.
4. Repeat the same validated command with `--apply` only on the approved offline cutover target. It commits once. The importer rejects a repeated load on an already imported database. Review grade distributions, cohort links, schedule collisions, membership counts, active logins and missing historical information before permitting traffic. Preserve source records for any information without an equivalent. If a source grade was private despite having a final result, withhold it from the import until publication status is resolved.
5. For rollback keep the source authoritative or switch to the restored pre-import target. Reconcile writes before switching after an opening. Follow the [recovery procedure](deployment.md).

The synthetic test `backend/migration/test_import.py` expects an isolated migrated target ending in `_test`. It explicitly commits a fictional cohort after testing duplicate detection, missing references and dry-run rollback. Run it once per clean test database. No live MySQL import or institutional cutover is implied by the fixture results.
