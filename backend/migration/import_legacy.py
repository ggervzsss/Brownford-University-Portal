"""Offline cutover tool. A read-only snapshot in, one serializable PostgreSQL transaction out."""

import argparse
import json
import os
import re
import sys
from collections import Counter
from uuid import NAMESPACE_URL, uuid5

import psycopg
from psycopg.rows import dict_row

TABLES = (
    "programs courses curriculums curriculum_courses sections users students faculty "
    "faculty_assignment schedules enrollments enrollment_courses grades notifications activity_log"
).split()


class Invalid(Exception):
    pass


def check(condition, message):
    if not condition:
        raise Invalid(message)


def identifier(entity, key):
    return str(uuid5(NAMESPACE_URL, f"brownford/legacy/{entity}/{key}"))


def semester(value):
    key = str(value).strip().lower()
    for number, options in enumerate(
        [
            ("1", "first", "1st semester"),
            ("2", "second", "2nd semester"),
            ("3", "summer"),
            ("4", "special"),
        ],
        1,
    ):
        if key in options:
            return number
    raise Invalid("unknown semester")


def snapshot():
    import pymysql

    config = json.loads(os.environ["MYSQL_READ_CONFIG"])
    result = {}
    with pymysql.connect(**config, cursorclass=pymysql.cursors.DictCursor) as source:
        with source.cursor() as cursor:
            cursor.execute("START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY")
            for table in TABLES:
                cursor.execute(f"select * from `{table}`")
                result[table] = list(cursor.fetchall())
        source.rollback()
    return result


class Importer:
    def __init__(self, db, data, placements):
        self.db, self.data, self.placements = db, data, placements
        self.links, self.counts = {}, Counter()
        self.context = "initial validation"

    def rows(self, table):
        for row in self.data[table]:
            self.context = f"{table} #{int(row.get('id', 0))}"
            yield row

    def sql(self, statement, *args):
        return self.db.execute(statement, args)

    def link(self, table, row, value):
        key = row["id"]
        check((table, key) not in self.links, "duplicate legacy identifier")
        self.links[table, key] = value
        self.sql(
            "insert into legacy_links(source_entity,source_key,new_key) values(%s,%s,%s)",
            table,
            str(key),
            value,
        )
        self.counts[table] += 1
        return value

    def ref(self, table, key):
        check((table, key) in self.links, "unresolved reference to " + table)
        return self.links[table, key]

    def reference(self, table, key, **fields):
        old = self.sql(f"select * from {table} where id=%s", key).fetchone()
        if old:
            check(
                all(old[k] == v for k, v in fields.items()),
                "conflict with existing " + table,
            )
            self.counts["reused"] += 1
        else:
            self.sql(
                f"insert into {table}(id,{','.join(fields)}) values(%s,{','.join(['%s'] * len(fields))})",
                key,
                *fields.values(),
            )

    def catalog(self):
        for p in self.rows("programs"):
            key = self.link("programs", p, p["code"])
            self.reference(
                "programs",
                key,
                name=p["name"],
                duration=p["years"],
                required_units=p["total_units"],
                status=p["status"].upper(),
            )
        for c in self.rows("courses"):
            key = self.link("courses", c, c["course_code"])
            self.reference(
                "courses",
                key,
                name=c["course_title"],
                units=c["units"],
                status=c["status"].upper(),
            )
        for c in self.rows("courses"):
            key = self.ref("courses", c["id"])
            seen = set()
            for field, kind in [
                ("prerequisites", "PRIOR"),
                ("corequisites", "COREQUISITE"),
            ]:
                for code in (c.get(field) or "").split(","):
                    code = code.strip()
                    if code.lower() in ("", "none"):
                        continue
                    check(code not in seen, "duplicate dependency")
                    seen.add(code)
                    self.sql(
                        "insert into dependencies values(%s,%s,%s) on conflict do nothing",
                        key,
                        code,
                        kind,
                    )
                    actual = self.sql(
                        "select kind from dependencies where course=%s and needed=%s",
                        key,
                        code,
                    ).fetchone()
                    check(
                        actual["kind"] == kind
                        or (kind == "PRIOR" and actual["kind"] == "REVIEW"),
                        "dependency conflict",
                    )
        check(
            not self.sql("""with recursive edges(course,needed) as (
          select course,needed from dependencies union select e.course,d.needed from edges e
          join dependencies d on d.course=e.needed) select 1 from edges where course=needed""").fetchone(),
            "cycle in imported dependency graph",
        )
        for c in self.rows("curriculums"):
            program = self.ref("programs", c["program_id"])
            key = self.link("curriculums", c, f"{program}-{c['year_effective']}")
            state = c["status"].upper()
            self.reference(
                "curricula",
                key,
                name=c["description"],
                description=c["description"],
                program=program,
                effective=c["year_effective"],
                status="RETIRED" if state == "INACTIVE" else state,
            )
            self.sql(
                "update curricula set target_units=(select required_units from programs where id=%s) where id=%s and target_units is null",
                program,
                key,
            )
        for a in self.rows("curriculum_courses"):
            version, code = (
                self.ref("curriculums", a["curriculum_id"]),
                self.ref("courses", a["course_id"]),
            )
            course = self.sql("select * from courses where id=%s", code).fetchone()
            old = self.sql(
                "select id from plan where curriculum=%s and course=%s", version, code
            ).fetchone()
            key = self.link(
                "curriculum_courses",
                a,
                old["id"] if old else identifier("plan", a["id"]),
            )
            self.reference(
                "plan",
                key,
                curriculum=version,
                course=code,
                level_no=a["year_level"],
                semester=semester(a["semester"]),
                mandatory=bool(a["required"]),
                units=course["units"],
                title=course["name"],
            )
            self.sql(
                """insert into plan_rules select %s,needed,kind,kind from dependencies where course=%s
                      on conflict do nothing""",
                key,
                code,
            )
        check(
            not self.sql("""select 1 from plan_rules d join plan p on p.id=d.assignment
          left join plan q on p.curriculum=q.curriculum and q.course=d.needed
          where q.id is null or (p.level_no,p.semester)<(q.level_no,q.semester)
          or (p.level_no,p.semester)=(q.level_no,q.semester) and d.kind='PRIOR'""").fetchone(),
            "unresolved or incorrectly sequenced requirement",
        )
        for t in self.placements.get("terms", []):
            self.sql(
                """insert into terms(academic_year,semester,begins,finishes,opens,closes,grade_due,closed)
                     values(%s,%s,%s,%s,%s,%s,%s,%s) on conflict do nothing""",
                *(
                    t[k]
                    for k in "academic_year semester begins finishes opens closes grade_due closed".split()
                ),
            )
        for s in self.rows("sections"):
            period = self.placements["sections"][str(s["id"])]
            key = self.link("sections", s, s["section_code"])
            curriculum = self.ref("curriculums", s["curriculum_id"])
            check(
                self.sql(
                    "select id from curricula where id=%s and program=%s",
                    curriculum,
                    self.ref("programs", s["program_id"]),
                ).fetchone(),
                "section program mismatch",
            )
            self.reference(
                "sections",
                key,
                curriculum=curriculum,
                academic_year=period["academic_year"],
                semester=semester(period["semester"]),
                level_no=period["level_no"],
                capacity=s["max_students"],
                active=s["status"].upper() == "ACTIVE",
            )

    def people(self):
        profiles = {}
        for table in ("students", "faculty"):
            for row in self.rows(table):
                check(
                    row["user_id"] not in profiles,
                    "duplicate student or faculty profile",
                )
                profiles[row["user_id"]] = row
        for u in self.rows("users"):
            key = self.link("users", u, identifier("account", u["id"]))
            role = u["role"].upper()
            profile = profiles.pop(u["id"], {})
            identity = "LEGACY-A-" + str(u["id"])
            program = version = admission = None
            if role in ("STUDENT", "FACULTY"):
                identity = profile[role.lower() + "_id"].upper()
                self.link("students" if role == "STUDENT" else "faculty", profile, key)
            if role == "STUDENT":
                cohort = self.placements["students"][str(profile["id"])]
                admission = cohort["admission"]
                program = self.ref("programs", profile["program_id"])
                version = self.ref("curriculums", cohort["curriculum_id"])
                check(
                    self.sql(
                        "select id from curricula where id=%s and program=%s",
                        version,
                        program,
                    ).fetchone(),
                    "cohort program mismatch",
                )
            hashed = u.get("password") or ""
            compatible = bool(
                re.fullmatch(r"\$2[aby]\$(?:1[0-5])\$[./A-Za-z0-9]{53}", hashed)
            )
            if not compatible:
                self.counts["reset_required"] += 1
            self.sql(
                """insert into accounts(id,username,university_id,name,email,password_hash,kind,program,curriculum,admission,
               first_name,middle_name,last_name,phone,address,gender,birth_date,active,last_login)
               values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                key,
                u["username"].lower(),
                identity,
                " ".join(
                    filter(
                        None, [u["first_name"], u.get("middle_name"), u["last_name"]]
                    )
                ),
                u["email"].lower(),
                hashed if compatible else "!reset-required",
                role,
                program,
                version,
                admission,
                u["first_name"],
                u.get("middle_name"),
                u["last_name"],
                profile.get("mobile_number"),
                profile.get("address"),
                profile.get("gender"),
                profile.get("date_of_birth") or None,
                compatible and u["status"].upper() == "ACTIVE",
                u.get("last_login"),
            )
        check(not profiles, "profile with missing user")
        check(
            not self.sql(
                "select 1 from accounts a join accounts b on lower(a.university_id)=b.username and a.id<>b.id"
            ).fetchone(),
            "ambiguous login",
        )

    def schedules(self):
        slots = {}
        for s in self.rows("schedules"):
            slots.setdefault((s["section_id"], s["curriculum_course_id"]), []).append(s)
        for a in self.rows("faculty_assignment"):
            section = self.ref("sections", a["section_id"])
            plan = self.ref("curriculum_courses", a["curriculum_course_id"])
            target = self.sql(
                """select p.course,s.academic_year,s.semester from sections s join plan p on p.curriculum=s.curriculum
                    and p.level_no=s.level_no and p.semester=s.semester where s.id=%s and p.id=%s""",
                section,
                plan,
            ).fetchone()
            check(
                target
                and target["academic_year"] == int(a["school_year"][:4])
                and target["semester"] == semester(a["semester"]),
                "assignment period mismatch",
            )
            faculty = (
                self.ref("faculty", a["faculty_id"]) if a.get("faculty_id") else None
            )
            key = self.link("faculty_assignment", a, identifier("class", a["id"]))
            meetings = slots.pop((a["section_id"], a["curriculum_course_id"]), [])
            check(meetings, "assignment needs a meeting")
            for i, s in enumerate(meetings):
                day = ["M", "T", "W", "TH", "F", "S", "SU"].index(s["day"].upper()) + 1
                start, end = [str(s[k]).split(":") for k in ("start_time", "end_time")]
                times = [f"{int(t[0]):02}:{int(t[1]):02}" for t in (start, end)]
                check(
                    "00:00" <= times[0] < times[1] <= "23:59" and s["room"].strip(),
                    "invalid meeting",
                )
                self.link(
                    "schedules", s, key if not i else identifier("meeting", s["id"])
                )
                if i == 0:
                    self.sql(
                        "insert into offerings values(%s,%s,%s,%s,%s,%s,%s,%s)",
                        key,
                        section,
                        target["course"],
                        faculty,
                        day,
                        *times,
                        s["room"],
                    )
                else:
                    self.sql(
                        "insert into meetings values(%s,%s,%s,%s,%s,%s)",
                        identifier("meeting", s["id"]),
                        key,
                        day,
                        *times,
                        s["room"],
                    )
        check(not slots, "unmatched meetings")
        check(
            not self.sql("""select 1 from timetable t join timetable b on t.slot_id<b.slot_id and t.weekday=b.weekday
             and t.starts<b.ends and b.starts<t.ends join sections x on t.section_id=x.id join sections y on b.section_id=y.id
             where x.academic_year=y.academic_year and x.semester=y.semester and
             (t.section_id=b.section_id or t.faculty=b.faculty or lower(t.room)=lower(b.room))""").fetchone(),
            "schedule conflict",
        )

    def records(self):
        courses = {}
        for row in self.rows("enrollment_courses"):
            courses.setdefault(row["enrollment_id"], []).append(
                self.ref("courses", row["course_id"])
            )
        for e in self.rows("enrollments"):
            student = self.ref("students", e["student_id"])
            key = self.link("enrollments", e, identifier("enrollment", e["id"]))
            sec = self.ref("sections", e["section_id"])
            self.sql(
                """insert into enrollments(id,student,section_id,status,created,curriculum,academic_year,semester)
                 select %s,%s,id,%s,%s,curriculum,academic_year,semester from sections where id=%s and semester=%s""",
                key,
                student,
                e["status"].upper(),
                e["created_at"],
                sec,
                semester(e["semester"]),
            )
            load = courses.pop(e["id"], [])
            check(load, "missing course selection")
            for code in load:
                result = self.sql(
                    """insert into registrations(id,enrollment,offering,title,units,instructor)
                     select %s,%s,o.id,c.name,c.units,o.faculty from offerings o join courses c on o.course=c.id
                     where o.section_id=%s and o.course=%s""",
                    identifier("registration", key + code),
                    key,
                    sec,
                    code,
                )
                check(result.rowcount == 1, "unmatched enrollment offering")
                self.counts["registrations"] += 1
        check(not courses, "orphaned enrollment courses")
        for g in self.rows("grades"):
            matches = self.sql(
                """select r.id,r.grade_state from registrations r join enrollments e on r.enrollment=e.id
                  join offerings o on r.offering=o.id where e.student=%s and o.course=%s and e.academic_year=%s
                  and e.semester=%s and e.status in ('APPROVED','COMPLETED')""",
                self.ref("students", g["student_id"]),
                self.ref("courses", g["course_id"]),
                int(g["school_year"][:4]),
                semester(g["semester"]),
            ).fetchall()
            check(len(matches) == 1, "grade has missing or ambiguous registration")
            key = self.link("grades", g, matches[0]["id"])
            check(
                self.sql(
                    "select count(*) as n from legacy_links where source_entity='grades' and new_key=%s",
                    key,
                ).fetchone()["n"]
                == 1,
                "duplicate grade",
            )
            result = g.get("final_grade") or None
            check(
                result is None
                or re.fullmatch(
                    r"(?:[1-4](?:\.\d{1,2})?|5(?:\.0{1,2})?|INC|DRP)", result
                ),
                "unknown historical rating",
            )
            self.sql(
                """update registrations set midterm=%s,finals=%s,result=%s,encoded_by=%s,encoded_at=%s,grade_state=%s where id=%s""",
                g.get("midterm_grade"),
                g.get("finals_grade"),
                result,
                self.ref("faculty", g["faculty_id"]),
                g["date_encoded"],
                "PUBLISHED" if result else "DRAFT",
                key,
            )
        check(
            not self.sql("""select 1 from sections s where capacity<(select count(*) from enrollments e
                  where s.id=e.section_id and status in ('APPROVED','COMPLETED'))""").fetchone(),
            "over capacity",
        )
        check(
            not self.sql("""select 1 from enrollments e join registrations g on g.enrollment=e.id
               where e.status='COMPLETED' and g.result is null""").fetchone(),
            "completed term has missing grade",
        )

    def history(self):
        for n in self.rows("notifications"):
            recipients = [
                self.ref(t, n[k])
                for k, t in [("student_id", "students"), ("faculty_id", "faculty")]
                if n.get(k)
            ]
            if len(recipients) != 1:
                self.counts["unroutable_notices"] += 1
                continue
            key = self.link("notifications", n, identifier("notice", n["id"]))
            self.sql(
                """insert into notices(id,recipient,message,page,seen,created,category)
                 values(%s,%s,%s,'notifications',%s,%s,'LEGACY')""",
                key,
                recipients[0],
                n["message"],
                bool(n["is_read"]),
                n["created_at"],
            )
        for a in self.rows("activity_log"):
            key = self.link("activity_log", a, identifier("event", a["id"]))
            self.sql(
                """insert into events(id,actor,message,created,category)
                  values(%s,coalesce((select id from accounts where username=lower(%s)),'legacy'),%s,%s,'LEGACY')""",
                key,
                a["username"],
                a["action"],
                a["timestamp"],
            )

    def run(self, apply=False):
        check(all(k in self.data for k in TABLES), "incomplete source snapshot")
        self.sql("set transaction isolation level serializable")
        self.sql(
            "select set_config('TimeZone',%s,true)",
            self.placements.get("timezone", "Asia/Manila"),
        )
        check(
            not self.sql("select 1 from legacy_links limit 1").fetchone(),
            "destination already imported",
        )
        self.catalog()
        self.people()
        self.schedules()
        self.records()
        self.history()
        differences = self.sql("""select c.id,c.target_units,sum(p.units) as mapped from curricula c join plan p on p.curriculum=c.id
                  group by c.id having c.target_units<>sum(p.units) order by c.id""").fetchall()
        self.sql("set constraints all immediate")
        if apply:
            self.db.commit()
        else:
            self.db.rollback()
        return {
            "committed": apply,
            "counts": dict(self.counts),
            "differences": differences,
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--placements", required=True)
    parser.add_argument(
        "--source", help="Offline JSON export instead of MYSQL_READ_CONFIG"
    )
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    job = None
    try:
        data = json.load(open(args.source)) if args.source else snapshot()
        with psycopg.connect(os.environ["TARGET_DSN"], row_factory=dict_row) as db:
            job = Importer(db, data, json.load(open(args.placements)))
            print(json.dumps(job.run(args.apply)))
    except Exception as e:
        # Never print driver diagnostics, row values, connection strings or source passwords.
        detail = str(e) if isinstance(e, Invalid) else type(e).__name__
        print(
            json.dumps(
                {
                    "committed": False,
                    "record": job.context if job else "configuration",
                    "error": detail,
                }
            ),
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
