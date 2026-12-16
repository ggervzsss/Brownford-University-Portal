import { RequestForm, Records, Grades } from "./StudentRecords";
import { useState } from "react";
import { CalendarDays, MapPin } from "lucide-react";
import { Status, Table, days } from "./components";
import { classes, usePortal } from "./context";
import type { Registration, Offering } from "./api";

export function Schedule({ compact = false }: { compact?: boolean }) {
  const { data: d } = usePortal();
  const list = classes(d)
    .flatMap((o) => [
      o,
      ...(d.meetings ?? [])
        .filter((m) => m.offering === o.id)
        .map((m) => ({ ...o, ...m })),
    ])
    .sort((a, b) => a.weekday - b.weekday || a.starts.localeCompare(b.starts));
  return (
    <div className={compact ? "" : "panel"}>
      {!list.length && (
        <p className="empty">
          No scheduled classes.{" "}
          {d.me.kind === "STUDENT" && (
            <a href="#enrollment">Check enrollment</a>
          )}
        </p>
      )}
      {list.slice(0, compact ? 5 : undefined).map((o) => (
        <article className="lesson" key={o.id}>
          <div className="when">
            {days[o.weekday].slice(0, 3)}
            <small>
              {o.starts} – {o.ends}
            </small>
          </div>
          <div>
            <strong>{d.courses.find((c) => c.id === o.course)?.name}</strong>
            <small>
              {o.course} · {o.section_id} {!compact && " · " + o.instructor}
            </small>
          </div>
          <span>
            <MapPin size={15} />
            {o.room}
          </span>
        </article>
      ))}
    </div>
  );
}
export function Workload() {
  const { data: d } = usePortal();
  const [id, set] = useState(d.me.kind === "ADMIN" ? "" : d.me.id);
  const list = d.offerings.filter((o) => !id || o.faculty === id);
  const units = (o: Offering) =>
    d.courses.find((c) => c.id === o.course)?.units ?? 0;
  const count = (o: Offering) =>
    d.registrations.filter(
      (g) => g.offering === o.id && g.status === "APPROVED",
    ).length;
  return (
    <section className="panel stack">
      {d.me.kind === "ADMIN" && (
        <label>
          Faculty member
          <select onChange={(e) => set(e.target.value)}>
            <option value="">All faculty</option>
            {d.accounts
              .filter((a) => a.kind === "FACULTY")
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        </label>
      )}
      <h2>{list.reduce((n, o) => n + units(o), 0)} teaching units</h2>
      <Table
        heads={[
          "Instructor",
          "Course",
          "Section",
          "Schedule",
          "Units",
          "Enrolled",
        ]}
      >
        {list.map((o) => (
          <tr key={o.id}>
            <td>{o.instructor}</td>
            <td>{o.course}</td>
            <td>{o.section_id}</td>
            <td>
              {days[o.weekday]} {o.starts}–{o.ends}
            </td>
            <td>{units(o)}</td>
            <td>{count(o)}</td>
          </tr>
        ))}
      </Table>
    </section>
  );
}

const marks = [
  "1.00",
  "1.25",
  "1.50",
  "1.75",
  "2.00",
  "2.25",
  "2.50",
  "2.75",
  "3.00",
  "5.00",
  "INC",
  "DRP",
];
function GradeRow({ g }: { g: Registration }) {
  const { save, busy } = usePortal();
  const [mid, setMid] = useState(g.midterm || "");
  const [final, setFinal] = useState(g.finals || "");
  const options = marks.map((m) => <option key={m}>{m}</option>);
  return (
    <tr>
      <td>
        {g.student_name}
        <small>{g.student}</small>
      </td>
      <td>
        <select
          aria-label={"Midterm for " + g.student_name}
          value={mid}
          onChange={(e) => setMid(e.target.value)}
        >
          <option value="">—</option>
          {options}
        </select>
      </td>
      <td>
        <select
          aria-label={"Finals for " + g.student_name}
          value={final}
          onChange={(e) => setFinal(e.target.value)}
        >
          {!g.result && <option value="">—</option>}
          {options}
        </select>
      </td>
      <td>{g.result ?? "—"}</td>
      <td>
        <button
          disabled={busy || !mid}
          className="secondary"
          onClick={() =>
            save(
              "/faculty/grades/" + g.id,
              { midterm: mid, finals: final || null },
              "PUT",
              "Grade published",
            )
          }
        >
          Publish
        </button>
      </td>
    </tr>
  );
}
function ClassList({ grading }: { grading: boolean }) {
  const { data: d } = usePortal();
  const [id, set] = useState(d.offerings[0]?.id);
  const list = d.registrations.filter((g) => g.offering === id);
  return (
    <section className="panel stack">
      {!d.offerings.length ? (
        <p>No assigned classes.</p>
      ) : (
        <>
          <label>
            Class
            <select value={id} onChange={(e) => set(e.target.value)}>
              {d.offerings.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.course} · {d.courses.find((c) => c.id === o.course)?.name}{" "}
                  · {o.section_id}
                </option>
              ))}
            </select>
          </label>
          <p>
            {list.length} students{" "}
            {grading && "· Publishing immediately notifies the student."}
          </p>
          <Table
            heads={
              grading
                ? ["Student", "Midterm", "Finals", "Final grade", "Action"]
                : ["Student ID", "Name", "Status"]
            }
          >
            {list.map((g) =>
              grading ? (
                <GradeRow key={g.id} g={g} />
              ) : (
                <tr key={g.id}>
                  <td>{g.student}</td>
                  <td>{g.student_name}</td>
                  <td>
                    <Status value={g.status} />
                  </td>
                </tr>
              ),
            )}
          </Table>
        </>
      )}
    </section>
  );
}
export function Academic({ page }: { page: string }) {
  const { data: d } = usePortal();
  switch (page) {
    case "workload":
      return <Workload />;
    case "schedule":
      return (
        <>
          <p className="caption">
            <CalendarDays size={18} />
            Weekly classes in campus local time
          </p>
          <Schedule />
        </>
      );
    case "enrollment":
      return (
        <div className="split">
          <RequestForm />
          <Records student={d.me.id} />
        </div>
      );
    case "grades":
      return <Grades student={d.me.id} />;
    default:
      return <ClassList grading={page === "grading"} />;
  }
}
