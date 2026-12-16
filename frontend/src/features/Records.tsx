import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { Transcript, Account, Assignment, Grade } from "../api";
import { usePortal, useRead, keyOf, periodName } from "../context";
import { Table } from "../components";
import { Downloads } from "../ui/Downloads";
import { Stats, Select, Pending, Form, fields, Field } from "../ui/Tools";
import { DirectoryPicker } from "./People";
export function gradeRemark(result?: string) {
  if (!result) return "Pending";
  if (result === "INC") return "Incomplete";
  if (result === "DRP") return "Dropped";
  return +result <= 3 ? "Passed" : "Failed";
}
export function GradeTable({ items }: { items: Grade[] }) {
  return items.length ? (
    <Table
      heads={["Course", "Units", "Midterm", "Finals", "Rating", "Remarks"]}
    >
      {items.map((x) => (
        <tr key={x.id}>
          <td className="wrap">
            <strong>{x.course}</strong> · {x.title}
            <small>
              {x.instructor} · {x.section_id}
            </small>
          </td>
          <td>{x.units}</td>
          <td>{x.midterm}</td>
          <td>{x.finals}</td>
          <td>
            <strong>{x.result}</strong>
          </td>
          <td>{gradeRemark(x.result)}</td>
        </tr>
      ))}
    </Table>
  ) : (
    <p className="empty">No published grades yet.</p>
  );
}
export function Records() {
  const {
    data: { me },
    save,
  } = usePortal();
  const admin = me.kind === "ADMIN";
  const [search] = useSearchParams();
  const [id, set] = useState(admin ? (search.get("id") ?? "") : me.id);
  const account = useRead<Account>(
    admin && id ? "/admin/accounts/" + id : undefined,
  );
  const student = admin ? account.data : me;
  const query = useRead<Transcript>(
    id ? (admin ? "/admin/records/" + id : "/student/records") : undefined,
  );
  const plan = useRead<{ courses: Assignment[] }>(
    admin && student?.curriculum
      ? "/admin/plan/" + student.curriculum
      : undefined,
  );
  const [period, choose] = useState("");
  const record = query.data;
  const linkedGrade = record?.history.find((x) => x.id === search.get("id"));

  const title =
    student?.name +
    " · " +
    student?.university_id +
    " · " +
    student?.curriculum;
  return (
    <div className="stack">
      {admin && (
        <DirectoryPicker
          kind="STUDENT"
          value={id}
          onChange={(v) => {
            choose("");
            set(v);
          }}
        />
      )}
      {!id ? (
        <p className="panel">
          Choose a student to review grades and credited subjects.
        </p>
      ) : !record ? (
        <Pending query={query} />
      ) : (
        <>
          {linkedGrade && (
            <p className="callout" role="status">
              {linkedGrade.course} · {linkedGrade.title} · {linkedGrade.result}{" "}
              · {gradeRemark(linkedGrade.result)}
            </p>
          )}
          <section className="panel">
            <header className="row flex">
              <div>
                <h2>{student?.name}</h2>
                <p>
                  {student?.university_id} · {student?.curriculum} ·{" "}
                  {record.cumulative.standing}
                </p>
              </div>
              <Downloads
                title="Academic performance"
                subtitle={title}
                heads={[
                  "Term",
                  "Weighted GPA",
                  "Unweighted",
                  "Attempted",
                  "Earned",
                  "Failed",
                  "Standing",
                ]}
                rows={[
                  ...Object.entries(record.periods),
                  ["Cumulative", record.cumulative] as const,
                ].map(([k, x]) => [
                  k,
                  x.gpa,
                  x.unweighted,
                  x.attempted,
                  x.earned,
                  x.failed,
                  x.standing,
                ])}
              />
            </header>
            <Stats
              values={{
                "Cumulative GPA": record.cumulative.gpa?.toFixed(3),
                Unweighted: record.cumulative.unweighted?.toFixed(3),
                Attempted: record.cumulative.attempted,
                Earned: record.cumulative.earned,
                Failed: record.cumulative.failed,
                Remaining: record.remaining,
              }}
            />
            <div className="progress">
              <progress
                max="100"
                value={record.progress}
                aria-label="Curriculum progress"
              />
              <strong>
                {record.progress}% of {record.target} units
              </strong>
            </div>
            <p>
              {record.eligible
                ? "Eligible for graduation review."
                : "Graduation requirements outstanding."}{" "}
              Credit and repeated courses count once toward completion.
            </p>
          </section>
          <section className="panel">
            <header className="tools">
              <Select
                name="term"
                label="Academic history"
                empty="All periods"
                optional
                options={Object.keys(record.periods).map((k) => [
                  k,
                  periodName({
                    academic_year: +k.split("-")[0],
                    semester: +k.split("-")[1],
                  }),
                ])}
                value={period}
                onChange={choose}
              />
              <Downloads
                title={period ? "Semester grade report" : "Academic history"}
                subtitle={title}
                heads={[
                  "Term",
                  "Code",
                  "Title",
                  "Units",
                  "Mid",
                  "Finals",
                  "Rating",
                  "Remarks",
                ]}
                rows={record.history
                  .filter((x) => !period || keyOf(x) === period)
                  .map((x) => [
                    keyOf(x),
                    x.course,
                    x.title,
                    x.units,
                    x.midterm,
                    x.finals,
                    x.result,
                    gradeRemark(x.result),
                  ])}
              />
            </header>
            {!record.history.length && (
              <p className="empty">Grades appear after faculty publication.</p>
            )}
            {Object.entries(record.periods)
              .filter(([k]) => !period || k === period)
              .map(([k, m]) => (
                <article className="term-report" key={k}>
                  <div className="row flex">
                    <h3>
                      {periodName(record.history.find((x) => keyOf(x) === k)!)}
                    </h3>
                    <span>
                      Semester GPA <strong>{m.gpa?.toFixed(3) ?? "—"}</strong> ·{" "}
                      {m.standing}
                    </span>
                  </div>
                  <GradeTable
                    items={record.history.filter((x) => keyOf(x) === k)}
                  />
                </article>
              ))}
          </section>
          {(admin || record.credits.length > 0) && (
            <section className="panel">
              <h2>Credited subjects</h2>
              {record.credits.map((c) => (
                <p key={c.course}>
                  {c.course} · {c.title} · {c.units} units
                </p>
              ))}
              {admin && (
                <Form
                  label="Record credit"
                  onSubmit={(f) =>
                    save("/admin/records/" + id + "/credits", fields(f), "POST")
                  }
                >
                  <div className="tools">
                    <Select
                      label="Course"
                      name="course"
                      empty="Choose a course"
                      options={(plan.data?.courses ?? [])
                        .filter((c) => !record.completed.includes(c.course))
                        .map((c) => [c.course, c.course + " · " + c.title])}
                    />
                    <Field name="reason" label="Basis for credit" />
                  </div>
                </Form>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
