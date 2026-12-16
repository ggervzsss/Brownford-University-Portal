import { ChevronRight } from "lucide-react";
import { useRead, usePortal, params, periodName } from "../context";
import type { Page, Enrollment, Load, Transcript } from "../api";
import { Notifications } from "./Inbox";
import { ScheduleList, hours } from "./Teaching";
import { Stats, Pending } from "../ui/Tools";
import { stamp, days } from "../components";
type Summary = Record<
  | "students"
  | "active_students"
  | "pending"
  | "enrolled"
  | "programs"
  | "courses"
  | "sections"
  | "faculty"
  | "conflicts"
  | "unassigned"
  | "corrections",
  number
>;
export function Home() {
  const {
    data: { me },
    period: t,
  } = usePortal();
  const admin = me.kind === "ADMIN",
    student = me.kind === "STUDENT";
  const period = { year: t?.academic_year ?? 0, semester: t?.semester ?? 0 };
  const filter = {
    academic_year: period.year,
    semester: period.semester,
    dir: "desc",
    size: 5,
  };
  const summary = useRead<Summary>(
    admin ? params("/admin/summary", period) : undefined,
  );
  const load = useRead<Load>(
    admin
      ? undefined
      : params(student ? "/student/schedule" : "/faculty/workload", period),
  );
  const queue = useRead<Page<Enrollment>>(
    admin
      ? params("/admin/enrollments", { ...filter, status: "PENDING" })
      : student
        ? params("/student/enrollments", filter)
        : undefined,
  );
  const records = useRead<Transcript>(student ? "/student/records" : undefined);
  const events = useRead<
    Page<{ id: string; message: string; created: string }>
  >(admin ? "/admin/events?size=4&dir=desc" : undefined);
  const a = summary.data,
    d = load.data,
    r = records.data;
  if (!d && !a) return <Pending query={admin ? summary : load} />;
  const units = d?.courses.reduce((n, c) => n + c.units, 0);
  const current =
    queue.data?.items.find((x) => x.status === "APPROVED") ??
    queue.data?.items[0];
  const heading = a
    ? a.pending + " pending " + (a.pending === 1 ? "request" : "requests")
    : student
      ? current?.status === "APPROVED"
        ? "Section " + current.section_id
        : current?.status === "PENDING"
          ? "Awaiting approval"
          : "Your academic overview"
      : d!.courses.length + " assigned classes";
  const today = new Date().getDay() || 7;
  const upcoming = d?.slots
    .slice()
    .sort(
      (a, b) => ((a.weekday - today + 7) % 7) - ((b.weekday - today + 7) % 7),
    );
  return (
    <>
      <section className="banner">
        <h2>{heading}</h2>
        <p>
          {a
            ? a.enrolled + " enrolled students"
            : student
              ? me.program +
                " · Year " +
                me.level_no +
                " · " +
                units +
                " enrolled units"
              : units +
                " teaching units · " +
                hours(d!.slots) +
                " hours per week"}
        </p>
        <a href={a ? "#/enrollments" : student ? "#/enrollment" : "#/classes"}>
          {a
            ? "Review requests"
            : student
              ? "View enrollment"
              : "View class lists"}
          <ChevronRight size={17} />
        </a>
      </section>
      <div className="period-line">
        <strong>{t ? periodName(t) : "No current term"}</strong>
        {t && (
          <span>
            {student || admin ? "Enrollment closes " + t.closes : ""}
            {admin ? " · " : ""}
            {!student ? "Grades due " + t.grade_due : ""}
          </span>
        )}
      </div>
      {a ? (
        <Stats
          values={{
            Students: a.students,
            Active: a.active_students,
            Faculty: a.faculty,
            Programs: a.programs,
            Courses: a.courses,
            Sections: a.sections,
          }}
        />
      ) : student ? (
        r && (
          <Stats
            values={{
              "Cumulative GPA": r.cumulative.gpa?.toFixed(3),
              "Academic standing": r.cumulative.standing,
              Progress: r.progress + "%",
              "Earned units": r.cumulative.earned,
            }}
          />
        )
      ) : (
        <Stats
          values={{
            Students: d!.students,
            "Grades outstanding": d!.courses.reduce(
              (n, c) => n + c.outstanding,
              0,
            ),
            [days[today] + " classes"]: d!.slots.filter(
              (x) => x.weekday === today,
            ).length,
          }}
        />
      )}
      <div className="split">
        <div className="stack">
          <section className="panel">
            <header className="row">
              <h2>{a ? "Enrollment queue" : "Weekly schedule"}</h2>
              <a href={a ? "#/enrollments" : "#/schedule"}>View all</a>
            </header>
            {a ? (
              queue.data?.items.length ? (
                queue.data.items.map((e) => (
                  <div className="record row" key={e.id}>
                    <div>
                      <strong>{e.student_name}</strong>
                      <small>
                        {e.university_id} · {e.section_id}
                      </small>
                    </div>
                    <a href={"#/enrollments?id=" + e.id}>Review</a>
                  </div>
                ))
              ) : (
                <p>No pending requests in this term.</p>
              )
            ) : (
              <ScheduleList
                courses={d?.courses}
                slots={upcoming ?? []}
                compact
              />
            )}
          </section>
          {a && (
            <section className="panel">
              <header className="row">
                <h2>Registrar activity</h2>
                <a href="#/activity">View log</a>
              </header>
              {events.data?.items.map((e) => (
                <div className="record" key={e.id}>
                  {e.message}
                  <small>{stamp(e.created)}</small>
                </div>
              ))}
            </section>
          )}
          {r && (
            <section className="panel">
              <header className="row">
                <h2>Latest results</h2>
                <a href="#/grades">View grades</a>
              </header>
              {!r.history.length && <p>No published grades yet.</p>}
              {r.history.slice(0, 4).map((x) => (
                <div className="record row" key={x.id}>
                  <span>
                    {x.course} · {x.title}
                  </span>
                  <strong>{x.result}</strong>
                </div>
              ))}
            </section>
          )}
        </div>
        <div className="stack">
          {a && (
            <section className="panel">
              <h2>Academic operations</h2>
              <p className="note">
                {a.unassigned} unassigned courses · {a.conflicts} conflicts
              </p>
              <div className="stack">
                <a href="#/scheduling">
                  Plan schedules <ChevronRight size={16} />
                </a>
                <a href="#/corrections">
                  {a.corrections} pending corrections <ChevronRight size={16} />
                </a>
              </div>
            </section>
          )}
          <section className="panel">
            <header className="row">
              <h2>Notifications</h2>
              <a href="#/notifications">View all</a>
            </header>
            <Notifications compact />
          </section>
        </div>
      </div>
    </>
  );
}
