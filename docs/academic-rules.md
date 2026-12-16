# Academic rules and policy decisions

## Catalog reconciliation

The source is AllDataInitializer at original revision 15a575b. We matched the five program codes, 99 distinct courses, 123 required placements, five 2025 versions and five sections of capacity 20. The original course graph has 91 distinct prerequisite links. Shared placements produce 107 version-specific links. There were no original corequisites. Demo mode adds a separate fictional computer science cohort and transactions.

| Program | Declared | Planned | Planned minus declared |
| --- | ---: | ---: | ---: |
| BSSTAT | 62 | 61 | −1 |
| BSA | 101 | 100 | −1 |
| BSIT | 56 | 61 | +5 |
| BSPSYCH | 51 | 61 | +10 |
| BSMM | 62 | 61 | −1 |

The curricula table highlights mismatches and shows unresolved requirements. Open a version for annual and semester totals. Confirm authoritative units with the registrar before graduation clearance. The software does not fabricate missing units. A higher declared threshold remains a requirement and all mandatory courses must be completed even when their units exceed the declared count.

### Publication and transition

Draft plans use the current catalog. Activate after resolving missing references, impossible sequences and cycles. Publication stores course names, units, requirements and target units. Retirement stops new assignments while existing students keep their plan. Duplicate to revise for another effective year. Each program has at most one version per effective year. Copies retain placement and required flags and use the latest course definitions at publication. Compare both plans before publishing. Existing students retain their version until an administrator records a reason for changing it with no ongoing requests or approvals. A course code is an identity, so create a new code for a distinct course.

PRIOR requires a published pass or recognized credit. COREQUISITE and CONCURRENT also allow the paired course in the same request. A REVIEW dependency retains its original prerequisite provenance. In production it requires a prior pass until a registrar authorizes simultaneous study in Academic terms, or records a specific enrollment exception. Demo mode enables simultaneous study for review pairs. Each permission requires the paired class, never an unconditional waiver.

| Courses under review | Same-term source prerequisite |
| --- | --- |
| STAT102, STAT103 | STAT101 |
| STAT105 | STAT104 |
| STAT203 | STAT201 |
| AUDIT201 | ACCTG201 |
| IT102, IT103 | IT101 |
| PSYCH102, PSYCH103 | PSYCH101 |
| MM102, MM103 | MM101 |

## Academic periods and scheduling

Use the starting year of the school year. Terms 1 and 2 are regular semesters, 3 is summer and 4 is a special term. The period key determines sequence. Opening and closing dates are inclusive. The current period drives initial navigation. An administrator may prepare future sections and open a separate window. Final closure requires all requests and grade sheets to be resolved. Closed periods cannot be edited. Imported reference section codes ending in 2526 are mapped to year one, semester one of 2025–26 with a provisional closed calendar. Demo dates and provisional dates assigned on an upgrade from the early remake are deliberately broad. Replace provisional calendars with institutional dates before use.

An offering is unique by section and course. Its repeating meetings use local wall time and day numbers Monday through Sunday. Adjacent intervals are allowed. Checks compare room, instructor, section and common enrolled students within the period. Avoid configuring overlapping periods for the same instructional cohort. Changing instructor resets unpublished work for the successor. Review unsent grades first. Published marks and their encoder remain in the original record.

## Enrollment

```mermaid
stateDiagram-v2
 [*] --> PENDING
 PENDING --> DECLINED
 PENDING --> CANCELLED
 PENDING --> APPROVED
 APPROVED --> WITHDRAWN
 APPROVED --> COMPLETED: all selected grades published
```

Each request names a section and distinct offerings. A pending request holds no seat. Approved and completed records both count toward that section's capacity. Withdrawal before grade entry releases the seat. Declines, cancellations and withdrawals require a reason. Admin direct registration validates both transitions inside the same transaction. Batch failures are reported independently.

The regular next load is the earliest year and semester with an unmet mandatory course. Returning students may skip calendar years. A failed or dropped course can be attempted in a later offering of the same plan stage. Do not re-enroll a passed or credited course. Resolve an INC through correction or a subsequent attempt. A prior open request or unfinished enrollment must be resolved first. Default term limits are 1–30 units. A reasoned registrar exception can change load, progression and prerequisite requirements for a specific request. It cannot waive active identity, curriculum matching, the registration window, capacity, instructor availability, schedule conflicts or duplicate checks. Use credits for verified equivalences after transfers. A pathway label alone grants no exception.

## Grades and standing

Faculty save drafts, submit completed pairs and publish unchanged submitted rows. A submitted grade is locked. For corrections after release the original encoder proposes replacement marks and a reason, and an administrator accepts or declines with an explanation. A revision check prevents stale overwrites. Students see released results only. Grade publication may complete the enrollment record even for an unsuccessful attempt. Academic progression separately checks passed and credited subjects.

Marks are 1.00 through 3.00 by 0.25, 5.00, INC or DRP. DRP takes precedence over INC, then numeric marks average at equal weights. Show the three-decimal mean and round half up to two decimals for the official result. A numeric result up to 3.00 passes.

- Semester GPA equals the sum of numeric results times recorded units divided by numeric attempted units for that period. Cumulative GPA repeats that calculation across periods. Both are shown to three decimals. The unweighted mean counts numeric attempts equally.
- Numeric failures count toward GPA and failed units. Repeated numeric attempts remain in the denominator. Every published attempt contributes attempted units including INC and DRP. INC and DRP contribute neither earned units nor GPA points. Non-graded transfer credit contributes earned units without GPA points. Earned units count a passing course once.
- Remaining units are the greater of unmet mandatory units and the target shortfall after applying recognized courses to the current plan. Progress and graduation eligibility are advisory. Outstanding enrollments prevent a positive graduation indicator.
- Starting thresholds are President's Lister through 1.50, Dean's Lister through 1.75, Good Standing through 3.00 and Probation above. Without numeric results standing is awaiting grades. Deployment variables can change these reporting thresholds. Recalculated standing follows current thresholds, while published ratings preserve the original computation.
