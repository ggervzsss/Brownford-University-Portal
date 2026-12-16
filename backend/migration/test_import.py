"""Only use a disposable, freshly migrated PostgreSQL database ending in _test."""

import os
from copy import deepcopy
from import_legacy import Importer, Invalid, TABLES
import psycopg
from psycopg.rows import dict_row

data = {k: [] for k in TABLES}
stamp = "2024-11-03T12:30:00"
data.update(
    programs=[
        dict(
            id=8,
            code="TEST",
            name="Synthetic Program",
            total_units=6,
            years=1,
            status="Active",
        )
    ],
    courses=[
        dict(
            id=1,
            course_code="TEST1",
            course_title="Test course",
            units=3,
            status="active",
        ),
        dict(
            id=2,
            course_code="TEST2",
            course_title="Test follow-up",
            units=3,
            status="active",
            prerequisites="TEST1",
        ),
    ],
    curriculums=[
        dict(
            id=10,
            program_id=8,
            year_effective=2024,
            description="Test curriculum",
            status="ACTIVE",
        )
    ],
    curriculum_courses=[
        dict(
            id=i, curriculum_id=10, course_id=i, year_level=1, semester=i, required=True
        )
        for i in (1, 2)
    ],
    sections=[
        dict(
            id=42,
            section_code="TEST-A",
            curriculum_id=10,
            program_id=8,
            max_students=5,
            status="active",
        )
    ],
    users=[
        dict(
            id=i,
            username="example" + str(i),
            email=f"example{i}@invalid.example",
            role=role,
            status="Active",
            first_name="Synthetic",
            last_name=role,
        )
        for i, role in enumerate(["STUDENT", "FACULTY"], 1)
    ],
    students=[dict(id=3, student_id="S-24-00001", user_id=1, program_id=8)],
    faculty=[dict(id=7, faculty_id="F-24-0001", user_id=2)],
    faculty_assignment=[
        dict(
            id=56,
            section_id=42,
            faculty_id=7,
            curriculum_course_id=1,
            semester=1,
            school_year="2024-2025",
        )
    ],
    schedules=[
        dict(
            id=i,
            curriculum_course_id=1,
            section_id=42,
            day=day,
            start_time="9:30",
            end_time="10:30",
            room="Synthetic",
        )
        for i, day in enumerate(["M", "TH"], 1)
    ],
    enrollments=[
        dict(
            id=7,
            student_id=3,
            section_id=42,
            semester=1,
            status="COMPLETED",
            created_at=stamp,
        )
    ],
    enrollment_courses=[dict(enrollment_id=7, course_id=1)],
    grades=[
        dict(
            id=12,
            student_id=3,
            course_id=1,
            faculty_id=7,
            semester=1,
            school_year="2024-2025",
            final_grade="1.63",
            midterm_grade="1.50",
            finals_grade="1.75",
            date_encoded=stamp,
        )
    ],
    notifications=[
        dict(
            id=3,
            student_id=3,
            message="Result available",
            is_read=True,
            created_at=stamp,
        )
    ],
    activity_log=[
        dict(id=1, username="example2", action="Published grade", timestamp=stamp)
    ],
)
placements = dict(
    sections={"42": dict(academic_year=2024, semester=1, level_no=1)},
    students={"3": dict(curriculum_id=10, admission=2024)},
    terms=[
        dict(
            academic_year=2024,
            semester=1,
            begins="2024-06-01",
            finishes="2024-12-30",
            opens="2024-05-01",
            closes="2024-06-15",
            grade_due="2024-12-30",
            closed=True,
        )
    ],
)

with psycopg.connect(os.environ["TARGET_DSN"], row_factory=dict_row) as db:
    if not db.info.dbname.endswith("_test"):
        raise RuntimeError("Use a disposable database ending in _test")
    for mode in ["duplicate", "missing", "dry-run", "commit"]:
        sample = deepcopy(data)
        if mode == "duplicate":
            sample["users"].append(sample["users"][0])
        if mode == "missing":
            sample["grades"][0]["student_id"] = 0
        try:
            report = Importer(db, sample, placements).run(mode == "commit")
            assert mode in ("dry-run", "commit")
            assert report["counts"]["reset_required"] == 2
        except Invalid as error:
            db.rollback()
            assert (mode == "duplicate" and "duplicate" in str(error)) or (
                mode == "missing" and "unresolved" in str(error)
            )
        assert bool(db.execute("select * from legacy_links").fetchone()) == (
            mode == "commit"
        )
        db.rollback()
    assert (
        db.execute(
            "select count(*) as n from timetable where section_id='TEST-A'"
        ).fetchone()["n"]
        == 2
    )
    assert (
        db.execute(
            "select g.result from registrations g join offerings o on o.id=g.offering where o.course='TEST1'"
        ).fetchone()["result"]
        == "1.63"
    )
    assert (
        db.execute(
            "select count(*) as n from accounts where program='TEST' and active"
        ).fetchone()["n"]
        == 0
    )
    print(
        "Synthetic duplicates, missing references, dry-run rollback and committed migration verified."
    )
