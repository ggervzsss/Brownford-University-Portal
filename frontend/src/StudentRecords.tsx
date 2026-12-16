import { useState } from "react";
import { Status, Table, days, stamp } from "./components";
import { term, usePortal } from "./context";
import type { Registration } from "./api";
export function RequestForm({ batch = false }: { batch?: boolean }) {
  const { data: d, save, busy } = usePortal();
  const last = d.enrollments.find((e) => e.status !== "DECLINED");
  const previous = d.sections.find((s) => s.id === last?.section_id);
  const next = previous
    ? (previous.level_no - 1) * 2 + previous.semester + 1
    : 1;
  const options = d.sections.filter(
    (s) =>
      s.active &&
      s.occupied < s.capacity &&
      d.offerings.some((o) => o.section_id === s.id) &&
      (batch ||
        (s.program === d.me.program &&
          (s.level_no - 1) * 2 + s.semester === next)),
  );
  const [selection, choose] = useState("");
  const section = options.find((s) => s.id === selection) ?? options[0];
  if (!batch && last && last.status !== "COMPLETED")
    return (
      <section className="panel stack">
        <h2>
          {last.status === "APPROVED"
            ? "Enrolled in " + last.section_id
            : "Request in review"}
        </h2>
        <p>
          {last.status === "APPROVED"
            ? "Your next enrollment opens when all final grades have been posted."
            : "You’ll receive a notification when the registrar reviews your request."}
        </p>
      </section>
    );
  if (!section)
    return (
      <p className="panel">No sections are open for enrollment at this time.</p>
    );
  const list = d.offerings.filter((o) => o.section_id === section.id);
  return (
    <form
      className="panel stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fields = new FormData(form);
        const request = {
          section: section.id,
          offerings: fields.getAll("offerings"),
        };
        if (batch) {
          if (
            await save(
              "/admin/batch",
              { students: fields.getAll("students"), request },
              "POST",
              "Students enrolled",
            )
          )
            form.reset();
        } else
          await save(
            "/student/enrollments",
            request,
            "POST",
            "Enrollment submitted",
          );
      }}
    >
      <h2>{batch ? "Enroll students" : "Request enrollment"}</h2>
      <label>
        Section
        <select value={section.id} onChange={(e) => choose(e.target.value)}>
          {options.map((s) => (
            <option key={s.id} value={s.id}>
              {s.id} · {term(s)}
            </option>
          ))}
        </select>
      </label>
      <p>{section.capacity - section.occupied} seats available</p>
      {batch && (
        <fieldset key={section.id}>
          <legend>Students in {section.program}</legend>
          {d.accounts
            .filter((a) => a.program === section.program && a.active)
            .map((a) => (
              <label className="check" key={a.id}>
                <input name="students" value={a.id} type="checkbox" />
                {a.name} · {a.id}
              </label>
            ))}
        </fieldset>
      )}
      <fieldset>
        <legend>Courses</legend>
        {list.map((o) => {
          const c = d.courses.find((c) => c.id === o.course)!;
          return (
            <label className="check" key={o.id}>
              <input
                type="checkbox"
                name="offerings"
                value={o.id}
                defaultChecked
              />
              <span>
                {c.name} · {c.units} units
                <small>
                  {o.course} · {days[o.weekday]} {o.starts}–{o.ends} ·{" "}
                  {o.instructor} · {o.room}
                </small>
                {(d.meetings ?? [])
                  .filter((m) => m.offering === o.id)
                  .map((m) => (
                    <small key={m.id}>
                      {days[m.weekday]} {m.starts}–{m.ends} · {m.room}
                    </small>
                  ))}
                {c.prerequisite && <small>Prerequisite {c.prerequisite}</small>}
                {c.corequisite && <small>Take with {c.corequisite}</small>}
              </span>
            </label>
          );
        })}
      </fieldset>
      <button disabled={busy} className="primary">
        {batch ? "Approve selected enrollments" : "Submit enrollment"}
      </button>
    </form>
  );
}
export function Records({ student }: { student: string }) {
  const { data: d } = usePortal();
  const list = d.enrollments.filter((e) => e.student === student);
  return (
    <section className="panel stack">
      <h2>Enrollment history</h2>
      {!list.length && <p>No enrollment requests yet.</p>}
      {list.map((e) => (
        <div key={e.id} className="record">
          <div className="row">
            <strong>{e.section_id}</strong>
            <Status value={e.status} />
          </div>
          <small>
            {term(d.sections.find((s) => s.id === e.section_id)!)} ·{" "}
            {stamp(e.created)}
          </small>
          <p>
            {d.registrations
              .filter((g) => g.enrollment === e.id)
              .map((g) => g.course)
              .join(", ")}
          </p>
        </div>
      ))}
    </section>
  );
}
export function Grades({ student }: { student: string }) {
  const { data: d } = usePortal();
  const [section, select] = useState("");
  const records = d.registrations.filter(
    (g) =>
      g.student === student && ["APPROVED", "COMPLETED"].includes(g.status),
  );
  const list = records.filter((g) => !section || g.section_id === section);
  const graded = list.filter((g) => g.result && Number(g.result));
  const units = (g: Registration) =>
    d.courses.find((c) => c.id === g.course)!.units;
  const total = graded.reduce((n, g) => n + units(g), 0);
  return (
    <section className="panel stack">
      {records.length > 0 && (
        <label>
          Academic term
          <select value={section} onChange={(e) => select(e.target.value)}>
            <option value="">All terms</option>
            {d.sections
              .filter((s) => records.some((g) => g.section_id === s.id))
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {term(s)} · {s.id}
                </option>
              ))}
          </select>
        </label>
      )}
      {total > 0 && (
        <h2>
          Weighted average ·{" "}
          {(
            graded.reduce((n, g) => n + Number(g.result) * units(g), 0) / total
          ).toFixed(2)}
        </h2>
      )}
      {!list.length ? (
        <p>No courses on your record yet.</p>
      ) : (
        <Table
          heads={[
            "Course",
            "Units",
            "Midterm",
            "Finals",
            "Final grade",
            "Remarks",
          ]}
        >
          {list.map((g) => (
            <tr key={g.id}>
              <td>
                <strong>
                  {d.courses.find((c) => c.id === g.course)?.name}
                </strong>
                <small>
                  {g.course} · {g.section_id}
                </small>
              </td>
              <td>{units(g)}</td>
              <td>{g.midterm ?? "—"}</td>
              <td>{g.finals ?? "—"}</td>
              <td>{g.result ?? "—"}</td>
              <td>
                {!g.result
                  ? "Pending"
                  : g.result === "INC"
                    ? "Incomplete"
                    : g.result === "DRP"
                      ? "Dropped"
                      : Number(g.result) <= 3
                        ? "Passed"
                        : "Failed"}
              </td>
            </tr>
          ))}
        </Table>
      )}
      <p>Only numeric final grades count toward the weighted average.</p>
    </section>
  );
}
