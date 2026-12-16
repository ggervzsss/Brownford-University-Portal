import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import type { Load, Roster, Slot, Class, Account } from "../api";
import { useRead, collect, usePortal, periodName, params } from "../context";
import { days, Table, Status, Modal, stamp } from "../components";
import {
  Select,
  PeriodPicker,
  Pending,
  Stats,
  Form,
  fields,
  Field,
  useGrid,
  Confirm,
} from "../ui/Tools";
import { DirectoryPicker } from "./People";
import { Downloads } from "../ui/Downloads";
import { slotText, Week } from "./Scheduling";
import { gradeRemark } from "./Records";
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
export function rating(mid: string, final: string) {
  if (!mid || !final) return ["", ""];
  const special = ["DRP", "INC"].find((x) => x === mid || x === final);
  if (special) return [special, special];
  const thousandths = (Number(mid) * 100 + Number(final) * 100) * 5;
  return [
    (thousandths / 1000).toFixed(3),
    (Math.round(thousandths / 10) / 100).toFixed(2),
  ];
}
export function hours(slots: Slot[]) {
  const minutes = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3);
  return +(
    slots.reduce((n, s) => n + minutes(s.ends) - minutes(s.starts), 0) / 60
  ).toFixed(2);
}
export function ScheduleList({
  slots,
  courses,
  compact = false,
}: {
  slots: Slot[];
  courses?: Class[];
  compact?: boolean;
}) {
  return !slots.length ? (
    <p className="empty">No meetings scheduled for this period.</p>
  ) : (
    <>
      {slots.slice(0, compact ? 5 : undefined).map((x) => (
        <article className="lesson" key={x.slot_id}>
          <div className="when">
            {days[x.weekday]}
            <small>
              {x.starts}–{x.ends}
            </small>
          </div>
          <div>
            <strong>
              {courses?.find((c) => c.id === x.offering_id)?.title ?? x.course}
            </strong>
            <small>
              {x.course} · {x.section_id} ·{" "}
              {courses?.find((c) => c.id === x.offering_id)?.instructor ??
                "Unassigned"}
            </small>
          </div>
          <span>{x.room}</span>
        </article>
      ))}
    </>
  );
}
type Changes = Record<string, Pick<Roster, "midterm" | "finals">>;
function Sheet({
  item,
  slots,
  grading,
}: {
  item: Class;
  slots: Slot[];
  grading: boolean;
}) {
  const { save, busy, period } = usePortal();
  const path = "/faculty/classes/" + item.id;
  const grid = useGrid<Roster>(path, "name", "asc", 50);
  const [draft, set] = useState<Changes>({});
  const [correction, edit] = useState<Roster>();
  const dirty = !!Object.keys(draft).length;
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    function protect(e: MouseEvent) {
      if (
        (e.target as Element)?.closest("a") &&
        !window.confirm("Discard unsaved grade changes?")
      )
        e.preventDefault();
    }
    function guard(e: Event) {
      const target = e.target as HTMLElement;
      if (
        !target.matches(
          'select[name="period"],select[name="offering"],button.logout',
        )
      )
        return;
      if (!window.confirm("Discard unsaved grade changes?")) {
        e.preventDefault();
        e.stopPropagation();
        if (target instanceof HTMLSelectElement)
          target.value =
            target.name === "period"
              ? period!.academic_year + "-" + period!.semester
              : item.id;
      }
    }
    document.addEventListener("change", guard, true);
    document.addEventListener("click", guard, true);
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", protect, true);
    return () => {
      document.removeEventListener("change", guard, true);
      document.removeEventListener("click", guard, true);
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", protect, true);
    };
  }, [dirty, period, item.id]);
  async function persist(state: string) {
    const entries = grid.items
      .filter((x) =>
        state === "PUBLISHED"
          ? x.grade_state === "SUBMITTED"
          : x.grade_state === "DRAFT" && (draft[x.id] || x.midterm),
      )
      .map((x) => ({
        id: x.id,
        revision: x.revision,
        midterm: (draft[x.id] ?? x).midterm,
        finals: (draft[x.id] ?? x).finals || null,
      }));
    if (!entries.length) return;
    if (
      await save(
        "/faculty/grades",
        { state, entries },
        "PUT",
        state === "DRAFT"
          ? "Draft saved"
          : state === "SUBMITTED"
            ? "Grades submitted"
            : "Grades released",
      )
    )
      set({});
  }
  const editable = grid.items.filter((x) => x.grade_state === "DRAFT");
  const complete = editable.filter((x) => draft[x.id] || x.midterm);
  const ready =
    complete.length > 0 &&
    complete.every(
      (x) => (draft[x.id] ?? x).midterm && (draft[x.id] ?? x).finals,
    );
  const assigned = slots.filter((x) => x.offering_id === item.id);
  return (
    <div className="stack">
      <div>
        <h2>
          {item.course} · {item.title}
        </h2>
        <p>
          {item.section_id} · {item.units} units · {item.enrolled} students
        </p>
        {assigned.map((s) => (
          <small key={s.slot_id}>{slotText(s)}</small>
        ))}
      </div>
      <div className="tools">
        {!dirty && grid.search}
        <a href={"#/" + (grading ? "classes" : "grading") + "?id=" + item.id}>
          {grading ? "View class list" : "Open grading sheet"}
        </a>
        <Downloads
          title={grading ? "Faculty grading sheet" : "Class list"}
          subtitle={
            item.course +
            " · " +
            item.section_id +
            " · " +
            (period ? periodName(period) : "") +
            " · " +
            assigned.map(slotText).join(", ")
          }
          heads={
            grading
              ? ["ID", "Student", "Midterm", "Finals", "Rating", "State"]
              : ["ID", "Student", "Email", "Phone", "Status"]
          }
          rows={async () =>
            (await collect<Roster>(grid.path)).map((x) =>
              grading
                ? [
                    x.university_id,
                    x.name,
                    x.midterm,
                    x.finals,
                    x.result,
                    x.grade_state,
                  ]
                : [x.university_id, x.name, x.email, x.phone, x.status],
            )
          }
        />
      </div>
      {grading ? (
        <>
          {!grid.query.data ? (
            <Pending query={grid.query} />
          ) : !grid.items.length ? (
            <p>No matching registrations.</p>
          ) : (
            <>
              <p>
                Enter both marks to submit. Each action applies to the visible
                rows. Submitted grades are locked for publication.
              </p>
              <div className="sheet">
                <Table
                  heads={[
                    "Student",
                    "Midterm",
                    "Finals",
                    "Computed",
                    "Rating",
                    "Remarks",
                    "Status",
                    "",
                  ]}
                >
                  {grid.items.map((x) => {
                    const values = draft[x.id] ?? x;
                    const [preview, final] = rating(
                      values.midterm,
                      values.finals,
                    );
                    return (
                      <tr key={x.id}>
                        <td>
                          <strong>{x.name}</strong>
                          <small>{x.university_id}</small>
                        </td>
                        {(["midterm", "finals"] as const).map((k) => (
                          <td key={k}>
                            {x.grade_state === "DRAFT" ? (
                              <select
                                aria-label={x.name + " " + k}
                                onKeyDown={(event) => {
                                  if (event.key !== "Enter") return;
                                  const cells = Array.from(
                                    event.currentTarget
                                      .closest("table")!
                                      .querySelectorAll("select"),
                                  );
                                  const index = cells.indexOf(
                                    event.currentTarget,
                                  );
                                  event.preventDefault();
                                  cells[
                                    index + (event.shiftKey ? -1 : 1)
                                  ]?.focus();
                                }}
                                value={values[k] ?? ""}
                                onChange={(e) =>
                                  set({
                                    ...draft,
                                    [x.id]: {
                                      midterm: values.midterm,
                                      finals: values.finals,
                                      [k]: e.target.value,
                                    },
                                  })
                                }
                              >
                                <option value="">—</option>
                                {marks.map((m) => (
                                  <option key={m}>{m}</option>
                                ))}
                              </select>
                            ) : (
                              values[k]
                            )}
                          </td>
                        ))}
                        <td>{preview || "—"}</td>
                        <td>
                          <strong>{final || "—"}</strong>
                        </td>
                        <td>{gradeRemark(final)}</td>
                        <td>
                          <Status value={x.grade_state} />
                          {x.published_at && (
                            <small>{stamp(x.published_at)}</small>
                          )}
                        </td>
                        <td>
                          {x.grade_state === "PUBLISHED" &&
                            x.original_encoder && (
                              <button className="link" onClick={() => edit(x)}>
                                Request correction
                              </button>
                            )}
                        </td>
                      </tr>
                    );
                  })}
                </Table>
              </div>
              {!dirty && grid.pager}
              <div className="actions sheet-actions">
                {editable.length > 0 && (
                  <>
                    <button
                      className="secondary"
                      disabled={
                        busy ||
                        !dirty ||
                        Object.entries(draft).some(([, v]) => !v.midterm)
                      }
                      onClick={() => persist("DRAFT")}
                    >
                      Save draft
                    </button>
                    <button
                      className="primary"
                      disabled={busy || !ready}
                      onClick={() => persist("SUBMITTED")}
                    >
                      Submit grades
                    </button>
                  </>
                )}
                {dirty && (
                  <>
                    <button className="link" onClick={() => set({})}>
                      Discard changes
                    </button>
                    <small role="status">Unsaved marks</small>
                  </>
                )}
                {!dirty &&
                  grid.items.some((x) => x.grade_state === "SUBMITTED") && (
                    <Confirm
                      label="Publish grades"
                      message="Release submitted grades on this page to students? Corrections will require registrar approval."
                      onConfirm={() => persist("PUBLISHED")}
                    />
                  )}
              </div>
            </>
          )}
        </>
      ) : (
        grid.render(
          {
            name: "Student",
            university_id: "University ID",
            email: "Email",
            _p: "Mobile",
            status: "Enrollment",
          },
          (x) => (
            <tr key={x.id}>
              <td>{x.name}</td>
              <td>{x.university_id}</td>
              <td>{x.email}</td>
              <td>{x.phone ?? "—"}</td>
              <td>
                <Status value={x.status} />
              </td>
            </tr>
          ),
          "No enrolled students yet.",
        )
      )}
      <CorrectionRequest correction={correction} edit={edit} />{" "}
    </div>
  );
}
type Released = Pick<
  Roster,
  | "id"
  | "name"
  | "midterm"
  | "finals"
  | "result"
  | "university_id"
  | "published_at"
  | "encoded_at"
> & {
  section_id: string;
  course: string;
  academic_year: number;
  semester: number;
};
function CorrectionRequest({
  correction,
  edit,
}: {
  correction?: Pick<Roster, "name" | "midterm" | "finals" | "id">;
  edit: (arg: undefined) => void;
}) {
  const { save } = usePortal();
  return (
    <>
      {" "}
      {correction && (
        <Modal
          title={"Correct " + correction.name}
          close={() => edit(undefined)}
        >
          <Form
            label="Send for review"
            onSubmit={async (f) => {
              if (
                await save(
                  "/faculty/corrections/" + correction.id,
                  fields(f),
                  "POST",
                )
              )
                edit(undefined);
            }}
          >
            <Select
              name="midterm"
              label="Midterm"
              value={correction.midterm}
              options={marks}
            />
            <Select
              name="finals"
              label="Finals"
              value={correction.finals}
              options={marks}
            />
            <Field name="reason" label="Reason" />
          </Form>
        </Modal>
      )}
    </>
  );
}
function ReleasedMarks() {
  const g = useGrid<Released>("/faculty/releases", "published_at", "desc");
  const [selected, edit] = useState<Released>();
  return (
    <>
      <div className="tools">{g.search}</div>
      <p className="note">
        Your published grades remain available here after a teaching assignment
        changes.
      </p>
      {g.render(
        {
          name: "Student",
          course: "Class",
          academic_year: "Period",
          _r: "Rating",
          published_at: "Published",
          _: "",
        },
        (x) => (
          <tr key={x.id}>
            <td>
              {x.name}
              <small>{x.university_id}</small>
            </td>
            <td>
              {x.course}
              <small>{x.section_id}</small>
            </td>
            <td>{periodName(x)}</td>
            <td>{x.result}</td>
            <td>{x.published_at ? stamp(x.published_at) : "Imported"}</td>
            <td>
              <button className="link" onClick={() => edit(x)}>
                Request correction
              </button>
            </td>
          </tr>
        ),
        "No released marks yet.",
      )}
      <CorrectionRequest correction={selected} edit={edit} />
    </>
  );
}
type Revision = {
  id: string;
  registration: string;
  university_id: string;
  course: string;
  section_id: string;
  old_result: string;
  old_midterm: string;
  old_finals: string;
  midterm: string;
  finals: string;
  requested_by: string;
  result: string;
  created: string;
  decision: string;
  reason: string;
  explanation: string;
};
export function Corrections() {
  const {
    data: { me },
    save,
  } = usePortal();
  const admin = me.kind === "ADMIN";
  const g = useGrid<Revision>(
    (admin ? "/admin" : "/faculty") + "/corrections",
    "created",
    "desc",
  );
  const [change, set] = useState<Revision>();
  const [history, toggle] = useState(false);
  const tabs = !admin && (
    <div className="tabs">
      <button aria-pressed={!history} onClick={() => toggle(false)}>
        Correction history
      </button>
      <button aria-pressed={history} onClick={() => toggle(true)}>
        My published grades
      </button>
    </div>
  );
  if (history && !admin)
    return (
      <section className="panel">
        {tabs}
        <ReleasedMarks />
      </section>
    );
  return (
    <section className="panel">
      {tabs}
      <div className="tools">
        {g.search}
        {g.filter("decision", "Decision", ["PENDING", "APPROVED", "DECLINED"])}
      </div>
      {g.render(
        {
          created: "Requested",
          course: "Class",
          _: "University ID",
          _r: "Revision",
          _e: "Reasons",
          decision: "Decision",
          _a: "",
        },
        (x) => (
          <tr key={x.id}>
            <td>{stamp(x.created)}</td>
            <td>
              {x.course}
              <small>{x.section_id}</small>
            </td>
            <td>{x.university_id}</td>
            <td>
              {x.old_result} → {x.result}
            </td>
            <td className="wrap">
              {x.reason}
              <small>{x.explanation}</small>
            </td>
            <td>
              <Status value={x.decision} />
            </td>
            <td>
              {admin && x.decision === "PENDING" && (
                <button className="link" onClick={() => set(x)}>
                  Review
                </button>
              )}
            </td>
          </tr>
        ),
        "No grade corrections to display.",
      )}
      {change && (
        <Modal title="Review grade correction" close={() => set(undefined)}>
          <Form
            label="Record decision"
            onSubmit={async (f) => {
              if (
                await save("/admin/corrections/" + change.id, {
                  approve: f.get("decision") === "Approve",
                  reason: f.get("reason"),
                })
              )
                set(undefined);
            }}
          >
            <p>
              {change.course} · {change.university_id} · {change.old_result} →{" "}
              {change.result}
            </p>
            <p>
              Midterm {change.old_midterm} → {change.midterm} · Finals{" "}
              {change.old_finals} → {change.finals}
            </p>
            <p>{change.reason}</p>
            <Select
              name="decision"
              label="Decision"
              options={["Approve", "Decline"]}
            />
            <Field name="reason" label="Explanation" />
          </Form>
        </Modal>
      )}
    </section>
  );
}
export function Teaching({ mode }: { mode: string }) {
  const {
    data: { me },
    period,
  } = usePortal();
  const admin = me.kind === "ADMIN",
    student = me.kind === "STUDENT";
  const [search] = useSearchParams();
  const [faculty, set] = useState(admin ? (search.get("id") ?? "") : me.id);
  const account = useRead<Account>(
    admin && faculty ? "/admin/accounts/" + faculty : undefined,
  );
  const [offering, choose] = useState(search.get("id") ?? "");
  const [weekly, toggle] = useState(false);
  const query = useRead<Load>(
    period && faculty
      ? params(
          admin
            ? "/admin/workload/" + faculty
            : student
              ? "/student/schedule"
              : "/faculty/workload",
          { year: period.academic_year, semester: period.semester },
        )
      : undefined,
  );
  const data = query.data;
  const item = data?.courses.find((c) => c.id === offering) ?? data?.courses[0];
  const sheet = mode === "classes" || mode === "grading";
  const person = account.data ?? me;
  const title = student ? "Certificate of Registration" : "Faculty workload";
  return (
    <section className="panel stack">
      <div className="tools">
        {admin && (
          <DirectoryPicker kind="FACULTY" value={faculty} onChange={set} />
        )}
        <PeriodPicker />
        {item && sheet && (
          <Select
            name="offering"
            label="Class"
            options={data!.courses.map((x) => [
              x.id,
              x.course + " · " + x.section_id,
            ])}
            value={item.id}
            onChange={choose}
          />
        )}
      </div>
      {period && (
        <p>
          {student
            ? "Enrollment closes " + period.closes
            : "Grades due " + period.grade_due}
          {period.closed ? " · Closed" : ""}
        </p>
      )}
      {!faculty ? (
        <p>Choose a faculty member to see their teaching load.</p>
      ) : admin && !account.data ? (
        <Pending query={account} />
      ) : !data ? (
        <Pending query={query} />
      ) : !item ? (
        <p className="empty">No classes for this period.</p>
      ) : sheet ? (
        <Sheet
          item={item}
          key={item.id}
          slots={data.slots}
          grading={mode === "grading"}
        />
      ) : (
        <>
          <header className="row flex">
            <h2>
              {mode === "schedule" && !student ? "Teaching schedule" : title}
            </h2>
            <Downloads
              title={title}
              subtitle={
                person.name +
                " · " +
                person.university_id +
                " · " +
                (period ? periodName(period) : "")
              }
              heads={[
                "Course",
                "Title",
                "Section",
                "Units",
                student ? "Instructor" : "Enrolled",
                "Meetings",
              ]}
              rows={data.courses.map((c) => [
                c.course,
                c.title,
                c.section_id,
                c.units,
                student ? c.instructor : c.enrolled,
                data.slots
                  .filter((x) => x.offering_id === c.id)
                  .map(slotText)
                  .join(", "),
              ])}
            />
          </header>
          <Stats
            values={{
              Classes: data.courses.length,
              Units: data.courses.reduce((n, x) => n + x.units, 0),
              "Weekly hours": hours(data.slots),
              ...(!student ? { "Unique students": data.students } : {}),
            }}
          />
          {mode === "workload" && (
            <Table
              heads={[
                "Course",
                "Section",
                "Units",
                "Meetings",
                "Students",
                "Hours",
                "",
              ]}
            >
              {data.courses.map((c) => {
                const slots = data.slots.filter((s) => s.offering_id === c.id);
                return (
                  <tr key={c.id}>
                    <td className="wrap">
                      <strong>{c.course}</strong>
                      <small>{c.title}</small>
                    </td>
                    <td>{c.section_id}</td>
                    <td>{c.units}</td>
                    <td>
                      {slots.map((s) => (
                        <small key={s.slot_id}>{slotText(s)}</small>
                      ))}
                    </td>
                    <td>{c.enrolled}</td>
                    <td>{hours(slots)}</td>
                    <td>
                      {!admin && (
                        <>
                          <a href={"#/classes?id=" + c.id}>Class list</a> ·{" "}
                          <a href={"#/grading?id=" + c.id}>Grade</a>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </Table>
          )}
          <div className="tabs">
            <button aria-pressed={!weekly} onClick={() => toggle(false)}>
              List
            </button>
            <button aria-pressed={weekly} onClick={() => toggle(true)}>
              Timetable
            </button>
          </div>
          {weekly ? (
            <Week slots={data.slots} />
          ) : (
            <ScheduleList courses={data.courses} slots={data.slots} />
          )}
        </>
      )}
    </section>
  );
}
