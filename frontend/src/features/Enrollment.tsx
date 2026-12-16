import { Confirm } from "../ui/Tools";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ArrowLeft, Plus } from "lucide-react";
import {
  usePortal,
  useRead,
  useList,
  collect,
  periodName,
  semesters,
} from "../context";
import {
  request,
  type Enrollment,
  type Account,
  type Options,
  type Section,
  type Transcript,
  type Rule,
  type Program,
} from "../api";
import { Modal, Status, Table, stamp } from "../components";
import { useGrid, Pending, Form, Field, Select, type Close } from "../ui/Tools";
import { Downloads } from "../ui/Downloads";
import { slotText } from "./Scheduling";
import { GradeTable } from "./Records";
import { termOptions } from "./Calendar";
type Review = {
  request: Enrollment;
  records: Transcript;
  options: Options;
  selected: { offering: string }[];
};
type Result = { key: string; success: boolean; message: string };
function RecordReview({
  id,
  close,
  edit,
}: { id: string; edit: (e: Review) => void } & Close) {
  const { save } = usePortal();
  const query = useRead<Review>("/admin/enrollments/" + id);
  if (!query.data) return <Pending query={query} />;
  const { request: e, options, records, selected } = query.data;
  const waiting = e.status === "PENDING";
  const decision = (action: string, reason?: string) =>
    save(
      "/admin/enrollments/" + id + "/" + action,
      { reason },
      "PUT",
      "Enrollment decision saved",
    ).then((ok) => {
      if (ok) close();
    });
  return (
    <div className="stack">
      <button className="link" onClick={close}>
        <ArrowLeft size={16} />
        Enrollment queue
      </button>
      <div className="row flex">
        <div>
          <h2>
            {e.section_id} · {periodName(e)}
          </h2>
          <p>
            {e.student_name} · {e.university_id}
          </p>
          <a href={"#/records?id=" + e.student}>View student record</a>
        </div>
        <Status value={e.status} />
      </div>
      {e.override_reason && (
        <p className="callout">Authorized exception · {e.override_reason}</p>
      )}
      <Table heads={["Course", "Units", "Instructor", "Requirements"]}>
        {options.courses
          .filter((c) => selected.some((s) => s.offering === c.offering))
          .map((c) => (
            <tr key={c.course}>
              <td className="wrap">
                {c.course} · {c.title}
              </td>
              <td>{c.units}</td>
              <td>{c.instructor}</td>
              <td>
                {options.rules
                  .filter((d) => d.course === c.course)
                  .map((d) => (
                    <small key={d.needed}>
                      {d.needed} ·{" "}
                      {records.completed.includes(d.needed)
                        ? "Passed or credited"
                        : d.kind}
                    </small>
                  ))}
              </td>
            </tr>
          ))}
      </Table>
      <h3>Previous results</h3>
      <GradeTable items={records.history} />
      {waiting && (
        <div className="actions">
          <Confirm
            label="Approve enrollment"
            message="Recheck eligibility and register the student?"
            onConfirm={() => decision("APPROVED")}
          />
          <button className="link" onClick={() => edit(query.data!)}>
            Edit request
          </button>
        </div>
      )}
      {(waiting || e.status === "APPROVED") && (
        <Form
          label="Record decision"
          onSubmit={(f) =>
            decision(String(f.get("action")), String(f.get("reason")))
          }
        >
          <div className="tools">
            <Select
              name="action"
              label="Other actions"
              options={waiting ? ["DECLINED", "CANCELLED"] : ["WITHDRAWN"]}
            />
            <Field name="reason" label="Reason" />
          </div>
        </Form>
      )}
    </div>
  );
}
export function EnrollmentPage() {
  const {
    data: { me },
    save,
    busy,
  } = usePortal();
  const admin = me.kind === "ADMIN";
  const [search] = useSearchParams();
  const [review, show] = useState(admin ? (search.get("id") ?? "") : "");
  const [edit, setEdit] = useState<Review>();
  const [section, choose] = useState(search.get("section") ?? "");
  const [students, setStudents] = useState<string[]>([]);
  const [selected, set] = useState<string[]>([]);
  const [confirm, open] = useState(false);
  const [results, report] = useState<Result[]>([]);
  const [ids, mark] = useState<string[]>([]);
  const [bulk, decide] = useState("");
  const [error, fail] = useState("");
  const [sending, send] = useState(false);
  const [creating, create] = useState(!!section);
  const [q, find] = useState("");
  const base = admin ? "/admin" : "/student";
  const g = useGrid<Enrollment>(base + "/enrollments", "created", "desc");
  const sections = useList<Section>(
    admin
      ? creating
        ? "/admin/catalog/sections?active=true"
        : undefined
      : "/student/sections",
  );
  const programs = useList<Program>(
    admin ? "/admin/catalog/programs" : undefined,
  );
  const current = sections.data?.find((s) => s.id === section);
  const people = useList<Account>(
    admin && current && !edit
      ? "/admin/accounts?kind=STUDENT&active=true&curriculum=" +
          current.curriculum
      : undefined,
  );
  const options = useRead<Options>(
    section ? base + "/options/" + section : undefined,
  );
  const transcript = useRead<Transcript>(
    !admin ? "/student/records" : undefined,
  );
  const previous = transcript.data;
  const chosen =
    options.data?.courses.filter((c) => selected.includes(c.offering)) ?? [];
  function reset() {
    create(false);
    choose("");
    set([]);
    setStudents([]);
    open(false);
    setEdit(undefined);
    decide("");
    mark([]);
    fail("");
  }
  function begin(s: string) {
    set([]);
    choose(s);
    setStudents([]);
    create(true);
    report([]);
  }
  async function batch(url: string, payload: unknown) {
    if (sending) return;
    send(true);
    fail("");
    try {
      const response = await request<Result[]>(url, "POST", payload);
      report(
        response.map((x) => ({
          ...x,
          key:
            people.data?.find((a) => a.id === x.key)?.name ??
            g.items.find((e) => e.id === x.key)?.student_name ??
            x.key,
        })),
      );
      await save("", undefined, "GET", "");
      reset();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      send(false);
    }
  }
  async function submit(f: FormData) {
    const payload = {
      section,
      offerings: selected,
      override_reason: f.get("override_reason") || null,
    };
    if (edit) {
      if (
        await save(
          "/admin/enrollments/" +
            edit.request.id +
            "?student=" +
            edit.request.student,
          payload,
        )
      )
        reset();
    } else if (admin)
      await batch("/admin/batch", {
        students,
        request: payload,
        approve: f.get("mode") === "direct",
      });
    else if (
      await save("/student/enrollments", payload, "POST", "Request submitted")
    )
      reset();
  }
  if (review)
    return (
      <section className="panel">
        <RecordReview
          id={review}
          close={() => show("")}
          edit={(v) => {
            show("");
            setEdit(v);
            choose(v.request.section_id);
            create(true);
            setStudents([v.request.student]);
            set(v.selected.map((x) => x.offering));
          }}
        />
      </section>
    );
  function requirement(rule: Rule) {
    if (previous?.completed.includes(rule.needed)) return "Satisfied";
    if (rule.kind === "PRIOR" || (rule.kind === "REVIEW" && !rule.allow_review))
      return "Prior pass required";
    return "May take together";
  }
  return (
    <div className="stack">
      {results.length > 0 && (
        <section className="panel" role="status">
          <h2>Batch results</h2>
          {results.map((x, i) => (
            <p key={i}>
              {x.key} · {x.success ? "Saved" : x.message}
            </p>
          ))}
        </section>
      )}
      {!admin && !creating && (
        <section className="panel">
          <header className="row flex">
            <div>
              <h2>Available sections</h2>
              <p>
                {me.curriculum} ·{" "}
                {previous?.next
                  ? "Next required load · Year " +
                    previous.next.split("-")[0] +
                    " · " +
                    semesters[+previous.next.split("-")[1]]
                  : "Check elective and graduation requirements"}
              </p>
            </div>
            <a href="#/grades">Previous grades</a>
          </header>
          {!sections.data ? (
            <Pending query={sections} />
          ) : !sections.data.length ? (
            <p>No open sections for this curriculum.</p>
          ) : (
            sections.data.map((s) => (
              <article key={s.id} className="record row">
                <div>
                  <strong>{s.id}</strong>
                  <p>
                    Year {s.level_no} · {periodName(s)}
                  </p>
                </div>
                <div>
                  {s.capacity - s.occupied} available seats
                  <small>
                    {s.assigned} of {s.planned} courses staffed
                  </small>
                  <small>
                    {g.items.find(
                      (e) =>
                        e.section_id === s.id &&
                        ["PENDING", "APPROVED", "COMPLETED"].includes(e.status),
                    )?.status ??
                      (!s.accepting
                        ? "Registration closed"
                        : s.occupied >= s.capacity
                          ? "At capacity"
                          : previous?.next &&
                              previous.next !== s.level_no + "-" + s.semester
                            ? "Earlier requirements outstanding"
                            : "Review course eligibility")}
                  </small>
                </div>
                <button
                  disabled={!s.accepting || s.occupied >= s.capacity}
                  className="secondary"
                  onClick={() => begin(s.id)}
                >
                  {s.accepting ? "View courses" : "Closed"}
                </button>
              </article>
            ))
          )}
        </section>
      )}
      {creating ? (
        <section className="panel stack">
          <button className="link" onClick={reset}>
            <ArrowLeft size={16} />
            Back to enrollments
          </button>
          <h2>
            {edit
              ? "Edit pending request"
              : admin
                ? "Register students"
                : "Choose courses"}
          </h2>
          {admin && !edit && (
            <Select
              name="section"
              label="Section"
              empty="Choose an open section"
              value={section}
              onChange={begin}
              options={(sections.data ?? [])
                .filter((s) => s.accepting)
                .map((s) => [
                  s.id,
                  s.id +
                    " · " +
                    periodName(s) +
                    " · " +
                    (s.capacity - s.occupied) +
                    " seats",
                ])}
            />
          )}
          {current && (
            <p>
              {current.id} · Year {current.level_no} · {periodName(current)} ·{" "}
              {current.capacity - current.occupied} seats available
            </p>
          )}
          {admin && !edit && section && (
            <fieldset>
              <legend>
                Students in this curriculum · {students.length} selected
              </legend>
              <input
                aria-label="Find student"
                type="search"
                placeholder="Search by name or ID"
                value={q}
                onChange={(e) => find(e.target.value)}
              />
              <div className="scroll-list">
                {people.data
                  ?.filter((a) =>
                    (a.name + a.university_id)
                      .toLowerCase()
                      .includes(q.toLowerCase()),
                  )
                  .map((a) => (
                    <label className="check" key={a.id}>
                      <input
                        type="checkbox"
                        checked={students.includes(a.id)}
                        onChange={(e) =>
                          setStudents(
                            e.target.checked
                              ? [...students, a.id]
                              : students.filter((x) => x !== a.id),
                          )
                        }
                      />
                      {a.name} · {a.university_id}
                    </label>
                  ))}
              </div>
              {!people.data?.length && (
                <p>No active students in this version.</p>
              )}
            </fieldset>
          )}
          {section &&
            (!options.data ? (
              <Pending query={options} />
            ) : (
              <>
                <fieldset>
                  <legend>
                    Study load · {chosen.reduce((n, c) => n + c.units, 0)} units
                  </legend>
                  {options.data.courses.map((c) => (
                    <label key={c.course} className="check">
                      <input
                        type="checkbox"
                        disabled={
                          !c.staffed || previous?.completed.includes(c.course)
                        }
                        checked={selected.includes(c.offering)}
                        onChange={(e) =>
                          set(
                            e.target.checked
                              ? [...selected, c.offering]
                              : selected.filter((x) => x !== c.offering),
                          )
                        }
                      />
                      <span>
                        <strong>
                          {c.course} · {c.title}
                        </strong>{" "}
                        · {c.units} units ·{" "}
                        {c.mandatory ? "Required" : "Elective"}
                        <small>
                          {previous?.completed.includes(c.course)
                            ? "Already completed"
                            : (c.instructor ?? "Awaiting faculty assignment")}
                        </small>
                        {options.data?.slots
                          .filter((x) => x.course === c.course)
                          .map((x) => (
                            <small key={x.slot_id}>{slotText(x)}</small>
                          ))}
                        {options.data?.rules
                          .filter((x) => x.course === c.course)
                          .map((x) => (
                            <small key={x.needed}>
                              {x.kind} · {x.needed} · {requirement(x)}
                            </small>
                          ))}
                      </span>
                    </label>
                  ))}
                </fieldset>
                <button
                  className="primary"
                  disabled={!selected.length || (admin && !students.length)}
                  onClick={() => open(true)}
                >
                  Review enrollment
                </button>
              </>
            ))}
          {confirm && (
            <Modal title="Review enrollment" close={() => open(false)}>
              <Form
                label={
                  edit
                    ? "Save request"
                    : admin
                      ? "Process enrollment"
                      : "Submit request"
                }
                onSubmit={submit}
              >
                <p>
                  {section} ·{" "}
                  {admin ? students.length + " student(s)" : me.name}
                </p>
                <ul>
                  {chosen.map((c) => (
                    <li key={c.course}>
                      {c.course} · {c.title} · {c.units} units
                    </li>
                  ))}
                </ul>
                {admin && !edit && (
                  <Select
                    name="mode"
                    label="Workflow"
                    options={[
                      ["pending", "Create pending requests"],
                      ["direct", "Enroll and approve immediately"],
                    ]}
                  />
                )}
                {admin && (
                  <label>
                    Exception reason (optional)
                    <textarea
                      name="override_reason"
                      defaultValue={edit?.request.override_reason}
                    />
                    <small>
                      Authorizes a load, progression or prerequisite exception
                      for the selected students. Leave empty for normal checks.
                    </small>
                  </label>
                )}
                {sending && <p role="status">Processing students…</p>}
                {error && <p role="alert">{error}</p>}
              </Form>
            </Modal>
          )}
        </section>
      ) : (
        <section className="panel">
          <header className="row flex">
            <h2>{admin ? "Enrollment queue" : "Enrollment history"}</h2>
            {admin && (
              <button className="primary" onClick={() => begin("")}>
                <Plus size={18} />
                New enrollment
              </button>
            )}
          </header>
          <div className="tools">
            {g.search}
            {g.filter("status", "Status", [
              "PENDING",
              "APPROVED",
              "DECLINED",
              "COMPLETED",
              "CANCELLED",
              "WITHDRAWN",
            ])}
            {admin && (
              <>
                {g.filter(
                  "program",
                  "Program",
                  programs.data?.map((x) => x.id) ?? [],
                )}
                {g.filter("semester", "Semester", termOptions)}
                <label>
                  Academic year
                  <input
                    type="number"
                    value={g.options.academic_year ?? ""}
                    onChange={(e) => g.set("academic_year", e.target.value)}
                  />
                </label>
                <label>
                  Section
                  <input
                    value={g.options.section_id ?? ""}
                    onChange={(e) => g.set("section_id", e.target.value)}
                  />
                </label>
                <Downloads
                  title="Enrollment summary"
                  heads={[
                    "ID",
                    "Student",
                    "Program",
                    "Section",
                    "Period",
                    "Status",
                  ]}
                  rows={async () =>
                    (await collect<Enrollment>(g.path)).map((x) => [
                      x.university_id,
                      x.student_name,
                      x.program,
                      x.section_id,
                      periodName(x),
                      x.status,
                    ])
                  }
                />
              </>
            )}
          </div>
          {admin && ids.length > 0 && (
            <div className="actions">
              <strong>{ids.length} selected</strong>
              {["APPROVED", "DECLINED"].map((s) => (
                <button className="secondary" key={s} onClick={() => decide(s)}>
                  {s === "APPROVED" ? "Approve selected" : "Decline selected"}
                </button>
              ))}
            </div>
          )}
          {bulk && (
            <Modal title="Bulk decision" close={() => decide("")}>
              <Form
                label="Confirm decision"
                onSubmit={(f) =>
                  batch("/admin/decisions", {
                    ids,
                    status: bulk,
                    reason: f.get("reason"),
                  })
                }
              >
                <p>
                  {ids.length} requests · {bulk}
                </p>
                {bulk === "DECLINED" && <Field label="Reason" name="reason" />}
                {error && <p role="alert">{error}</p>}
              </Form>
            </Modal>
          )}
          {g.render(
            {
              ...(admin ? { _check: "Select", student_name: "Student" } : {}),
              section_id: "Section",
              status: "Status",
              created: "Submitted",
              _: "",
            },
            (e) => (
              <tr key={e.id}>
                {admin && (
                  <>
                    <td>
                      {e.status === "PENDING" && (
                        <input
                          aria-label={"Select " + e.student_name}
                          type="checkbox"
                          checked={ids.includes(e.id)}
                          onChange={(ev) =>
                            mark(
                              ev.target.checked
                                ? [...ids, e.id]
                                : ids.filter((x) => x !== e.id),
                            )
                          }
                        />
                      )}
                    </td>
                    <td>
                      {e.student_name}
                      <small>{e.university_id}</small>
                    </td>
                  </>
                )}
                <td>
                  {e.section_id}
                  <small>{periodName(e)}</small>
                </td>
                <td>
                  <Status value={e.status} />
                  <small className="wrap">{e.reason}</small>
                </td>
                <td>{stamp(e.created)}</td>
                <td>
                  {admin ? (
                    <button
                      className="secondary"
                      disabled={busy}
                      onClick={() => show(e.id)}
                    >
                      Review
                    </button>
                  ) : (
                    ["APPROVED", "COMPLETED"].includes(e.status) && (
                      <a
                        href={
                          "#/schedule?period=" +
                          e.academic_year +
                          "-" +
                          e.semester
                        }
                      >
                        Registration
                      </a>
                    )
                  )}
                </td>
              </tr>
            ),
            "No enrollment requests yet.",
          )}
        </section>
      )}
    </div>
  );
}
