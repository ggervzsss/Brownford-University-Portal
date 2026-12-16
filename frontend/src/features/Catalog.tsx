import { useState } from "react";
import { Plus, Trash2, ArrowLeft } from "lucide-react";
import type {
  Program,
  Course,
  Curriculum,
  Plan,
  Rule,
  Assignment,
} from "../api";
import { useRead, useList, usePortal, collect, semesters } from "../context";
import { pretty, Modal, Status, Table } from "../components";
import { termOptions } from "./Calendar";
import {
  Form,
  fields,
  Field,
  Select,
  Pending,
  useGrid,
  Confirm,
  type Close,
} from "../ui/Tools";
import { Downloads } from "../ui/Downloads";
const base = "/admin/catalog/";
const states = ["ACTIVE", "INACTIVE", "ARCHIVED"];
export const codes = (
  rows?: { id: string; name: string }[],
): [string, string][] => rows?.map((x) => [x.id, x.id + " · " + x.name]) ?? [];
function Identity({ item }: { item?: Program | Course | Curriculum | null }) {
  return (
    <div className="pair">
      <Field
        name="id"
        label="Code"
        value={item?.id}
        readOnly={!!item}
        pattern="[A-Z0-9._\\-]{1,24}"
      />
      <Field name="name" label="Name" value={item?.name} />
    </div>
  );
}
function Programs({ versions }: { versions: (id: string) => void }) {
  const g = useGrid<Program>(base + "programs", "id");
  const { save } = usePortal();
  const [edit, open] = useState<Program | null>();
  return (
    <>
      <div className="tools">
        {g.search}
        {g.filter("status", "Status", states)}
        <Downloads
          title="Programs"
          heads={[
            "Code",
            "Name",
            "Duration",
            "Required units",
            "Versions",
            "Status",
          ]}
          rows={async () =>
            (await collect<Program>(g.path)).map((x) => [
              x.id,
              x.name,
              x.duration,
              x.required_units,
              x.versions,
              x.status,
            ])
          }
        />
        <button className="primary" onClick={() => open(null)}>
          <Plus size={18} />
          New program
        </button>
      </div>
      {g.render(
        {
          id: "Code",
          name: "Program",
          duration: "Years",
          required_units: "Units",
          status: "Status",
          _v: "Curricula",
          _: "",
        },
        (x) => (
          <tr key={x.id}>
            <td>
              <strong>{x.id}</strong>
            </td>
            <td className="wrap">{x.name}</td>
            <td>{x.duration}</td>
            <td>{x.required_units ?? "—"}</td>
            <td>
              <Status value={x.status} />
            </td>
            <td>
              <button className="link" onClick={() => versions(x.id)}>
                {x.versions} versions
              </button>
            </td>
            <td>
              <button className="link" onClick={() => open(x)}>
                Edit
              </button>
            </td>
          </tr>
        ),
      )}
      {edit !== undefined && (
        <Modal
          title={edit ? "Edit program" : "New program"}
          close={() => open(undefined)}
        >
          <Form
            onSubmit={async (f) => {
              if (
                await save(base + "programs", fields(f), edit ? "PUT" : "POST")
              )
                open(undefined);
            }}
          >
            <Identity item={edit} />
            <div className="pair">
              <Field
                name="duration"
                label="Duration in years"
                type="number"
                min={1}
                max={8}
                value={edit?.duration ?? 4}
              />
              <Field
                name="required_units"
                label="Required units"
                type="number"
                min={1}
                max={999}
                value={edit?.required_units}
              />
            </div>
            <Select
              name="status"
              label="Status"
              options={states}
              value={edit?.status}
            />
          </Form>
        </Modal>
      )}
    </>
  );
}
function CourseEditor({ item, close }: { item: Course | null } & Close) {
  const { save } = usePortal();
  const details = useRead<{ rules: Rule[]; plans: Assignment[] }>(
    item ? base + "courses/" + item.id : undefined,
  );
  const courses = useList<Course>(base + "courses");
  const [rules, set] = useState<Rule[]>();
  const current = rules ?? details.data?.rules ?? [];
  return (
    <Modal title={item ? "Edit " + item.id : "New course"} close={close}>
      {item && !details.data ? (
        <Pending query={details} />
      ) : (
        <Form
          onSubmit={async (f) => {
            if (
              await save(
                base + "courses",
                { ...fields(f), rules: current },
                item ? "PUT" : "POST",
              )
            )
              close();
          }}
        >
          <Identity item={item} />
          <div className="pair">
            <Field
              type="number"
              name="units"
              label="Units"
              min={1}
              max={12}
              value={item?.units ?? 3}
            />
            <Select
              name="status"
              label="Status"
              options={states}
              value={item?.status}
            />
          </div>
          <fieldset>
            <legend>Course requirements</legend>
            {current.map((rule, i) => (
              <div className="actions" key={i}>
                <Select
                  name={"needed" + i}
                  label="Course"
                  empty="Select course"
                  options={codes(
                    courses.data?.filter((x) => x.id !== item?.id),
                  )}
                  value={rule.needed}
                  onChange={(v) =>
                    set(
                      current.map((x, j) =>
                        i === j ? { ...x, needed: v } : x,
                      ),
                    )
                  }
                />
                <Select
                  name={"kind" + i}
                  label="Requirement"
                  options={["PRIOR", "COREQUISITE", "CONCURRENT", "REVIEW"]}
                  value={rule.kind}
                  onChange={(v) =>
                    set(
                      current.map((x, j) => (i === j ? { ...x, kind: v } : x)),
                    )
                  }
                />
                <button
                  className="icon"
                  aria-label="Remove requirement"
                  type="button"
                  onClick={() => set(current.filter((_, j) => i !== j))}
                >
                  <Trash2 />
                </button>
              </div>
            ))}
            <button
              className="link"
              type="button"
              onClick={() =>
                set([
                  ...current,
                  {
                    needed: "",
                    kind: "PRIOR",
                    course: "",
                    allow_review: false,
                  },
                ])
              }
            >
              + Add requirement
            </button>
          </fieldset>
          {item && (
            <p>
              Changes apply to future publications. Included in{" "}
              {details.data?.plans.map((x) => x.curriculum).join(", ") ||
                "no curricula"}
              .
            </p>
          )}
        </Form>
      )}
    </Modal>
  );
}
function Courses() {
  const g = useGrid<Course>(base + "courses", "id");
  const [edit, open] = useState<Course | null>();
  const programs = useList<Program>(base + "programs");
  return (
    <>
      <div className="tools">
        {g.search}
        {g.filter("program", "Program", programs.data?.map((x) => x.id) ?? [])}
        {g.filter("status", "Status", states)}
        <Downloads
          title="Course catalog"
          heads={["Code", "Title", "Units", "Status"]}
          rows={async () =>
            (await collect<Course>(g.path)).map((x) => [
              x.id,
              x.name,
              x.units,
              x.status,
            ])
          }
        />
        <button className="primary" onClick={() => open(null)}>
          <Plus size={18} />
          New course
        </button>
      </div>
      {g.render(
        {
          id: "Code",
          name: "Course title",
          units: "Units",
          status: "Status",
          _: "",
        },
        (x) => (
          <tr key={x.id}>
            <td>
              <strong>{x.id}</strong>
            </td>
            <td className="wrap">{x.name}</td>
            <td>{x.units}</td>
            <td>
              <Status value={x.status} />
            </td>
            <td>
              <button className="link" onClick={() => open(x)}>
                Edit requirements
              </button>
            </td>
          </tr>
        ),
      )}
      {edit !== undefined && (
        <CourseEditor item={edit} close={() => open(undefined)} />
      )}
    </>
  );
}
function PlanEditor({ version: v, close }: { version: Curriculum } & Close) {
  const { save } = usePortal();
  const draft = v.status === "DRAFT";
  const query = useRead<Plan>("/admin/plan/" + v.id);
  const [compare, pick] = useState("");
  const second = useRead<Plan>(compare ? "/admin/plan/" + compare : undefined);
  const others = useList<Curriculum>(base + "curricula?program=" + v.program);
  const courses = useList<Course>(
    draft ? base + "courses?status=ACTIVE" : undefined,
  );
  const [copy, duplicate] = useState(false);
  if (!query.data) return <Pending query={query} />;
  const { courses: items, rules } = query.data;
  const total = (xs: Assignment[]) => xs.reduce((sum, c) => sum + c.units, 0);
  const requirements = (c: Assignment) =>
    rules
      .filter((r) => r.course === c.course)
      .map((r) => r.needed + " · " + pretty(r.kind))
      .join(", ");
  const years = Array.from(new Set(items.map((c) => c.level_no)));
  return (
    <div className="stack">
      <button className="link" onClick={close}>
        <ArrowLeft size={18} />
        Versions
      </button>
      <div className="row flex">
        <div>
          <h2>{v.name}</h2>
          <p>
            {v.id} · Effective {v.effective} · {pretty(v.status)}
          </p>
        </div>
        <Downloads
          title="Curriculum"
          subtitle={v.name}
          heads={[
            "Year",
            "Term",
            "Code",
            "Course",
            "Units",
            "Type",
            "Requirements",
          ]}
          rows={items.map((c) => [
            c.level_no,
            semesters[c.semester],
            c.course,
            c.title,
            c.units,
            c.mandatory ? "Required" : "Elective",
            requirements(c),
          ])}
        />
      </div>
      <p>{v.description}</p>
      <div className={total(items) !== v.declared ? "callout" : "note"}>
        {total(items)} planned units · {v.declared ?? "No"} declared units.{" "}
        {total(items) !== v.declared &&
          "Reconcile the unit difference before certifying completion."}{" "}
        {rules.filter((x) => x.kind === "REVIEW").length} requirements under
        review.
      </div>
      <div className="tools">
        <Select
          label="Compare with"
          name="compare"
          empty="Select version"
          optional
          options={codes(others.data?.filter((x) => x.id !== v.id))}
          value={compare}
          onChange={pick}
        />
        <button className="secondary" onClick={() => duplicate(true)}>
          Duplicate
        </button>
        {v.status !== "RETIRED" && (
          <Confirm
            label={draft ? "Activate curriculum" : "Retire curriculum"}
            message={
              draft
                ? "Freeze this plan for new admissions? Future edits require a new version."
                : "Stop new admissions to this version? Existing students keep their plans."
            }
            onConfirm={async () => {
              if (
                await save(
                  base +
                    "curricula/" +
                    v.id +
                    "/" +
                    (draft ? "activate" : "retire"),
                )
              )
                close();
            }}
          />
        )}
      </div>
      {second.data && (
        <div className="comparison">
          <h3>
            {compare} · {total(second.data.courses)} units
          </h3>
          {[
            ...new Set([...items, ...second.data.courses].map((x) => x.course)),
          ].map((code) => {
            const describe = (list: Assignment[]) => {
              const x = list.find((c) => c.course === code);
              return x
                ? "Y" +
                    x.level_no +
                    " T" +
                    x.semester +
                    " · " +
                    x.units +
                    " units · " +
                    (x.mandatory ? "Required" : "Elective")
                : "Absent";
            };
            return (
              <div className="record row" key={code}>
                <strong>{code}</strong>
                <span>{describe(items)}</span>
                <span>{describe(second.data.courses)}</span>
              </div>
            );
          })}
        </div>
      )}
      {draft && (
        <Form
          label="Assign course"
          onSubmit={(f) =>
            save(
              base + "plan",
              {
                ...fields(f),
                curriculum: v.id,
                mandatory: f.get("type") === "Required",
              },
              "POST",
            )
          }
        >
          <div className="tools">
            <Select
              name="course"
              label="Course"
              empty="Choose course"
              options={codes(
                courses.data?.filter(
                  (x) => !items.some((c) => c.course === x.id),
                ),
              )}
            />
            <Field
              name="level_no"
              label="Year level"
              type="number"
              min={1}
              max={8}
              value={1}
            />
            <Select name="semester" label="Semester" options={termOptions} />
            <Select
              name="type"
              label="Classification"
              options={["Required", "Elective"]}
            />
          </div>
        </Form>
      )}
      {years.map((y) => {
        const year = items.filter((c) => c.level_no === y);
        return (
          <section key={y} className="plan-year">
            <h3>
              Year {y} · {total(year)} units
            </h3>
            {Array.from(new Set(year.map((c) => c.semester))).map((t) => {
              const term = year.filter((c) => c.semester === t);
              return (
                <div key={t}>
                  <h4>
                    {semesters[t]} · {total(term)} units
                  </h4>
                  <Table
                    heads={[
                      "Course",
                      "Title",
                      "Units",
                      "Classification",
                      "Requirements",
                      "",
                    ]}
                  >
                    {term.map((c) => (
                      <tr key={c.id}>
                        <td>{c.course}</td>
                        <td className="wrap">{c.title}</td>
                        <td>{c.units}</td>
                        <td>{c.mandatory ? "Required" : "Elective"}</td>
                        <td className="wrap">{requirements(c) || "—"}</td>
                        <td>
                          {draft && (
                            <button
                              className="icon"
                              aria-label={"Remove " + c.course}
                              onClick={() =>
                                save(base + "plan/" + c.id, undefined, "DELETE")
                              }
                            >
                              <Trash2 />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </Table>
                </div>
              );
            })}
          </section>
        );
      })}
      {copy && (
        <VersionForm
          program={v.program}
          source={v}
          close={() => duplicate(false)}
        />
      )}
    </div>
  );
}
function VersionForm({
  program,
  source,
  close,
  edit,
}: { program: string; source?: Curriculum; edit?: boolean } & Close) {
  const programs = useList<Program>(base + "programs");
  const { save } = usePortal();
  return (
    <Modal
      title={
        edit ? "Edit draft" : source ? "Duplicate version" : "New curriculum"
      }
      close={close}
    >
      <Form
        label="Save draft"
        onSubmit={async (f) => {
          if (
            await save(
              base + "curricula",
              { ...fields(f), copy: edit ? undefined : source?.id },
              edit ? "PUT" : "POST",
            )
          )
            close();
        }}
      >
        <Identity item={edit ? source : undefined} />
        <Select
          name="program"
          label="Program"
          options={codes(programs.data)}
          value={program}
          empty="Choose program"
        />
        <Field
          label="Effective year"
          type="number"
          name="effective"
          value={edit ? source?.effective : new Date().getFullYear()}
        />
        <label>
          Description
          <textarea name="description" defaultValue={source?.description} />
        </label>
      </Form>
    </Modal>
  );
}
function Versions({ program }: { program: string }) {
  const g = useGrid<Curriculum>(
    base + "curricula" + (program ? "?program=" + program : ""),
    "effective",
    "desc",
  );
  const [edit, open] = useState<Curriculum | null>(),
    [view, show] = useState<Curriculum>();
  if (view) return <PlanEditor version={view} close={() => show(undefined)} />;
  return (
    <>
      <div className="tools">
        {g.search}
        {g.filter("status", "Status", ["ACTIVE", "DRAFT", "RETIRED"])}
        <button className="primary" onClick={() => open(null)}>
          <Plus size={18} />
          New curriculum
        </button>
      </div>
      {g.render(
        {
          name: "Curriculum",
          effective: "Effective",
          status: "Status",
          calculated: "Units / declared",
          _r: "Review",
          _: "",
        },
        (x) => (
          <tr key={x.id}>
            <td>
              <button className="link" onClick={() => show(x)}>
                {x.name}
              </button>
              <small>{x.id}</small>
            </td>
            <td>{x.effective}</td>
            <td>
              <Status value={x.status} />
            </td>
            <td className={x.calculated !== x.declared ? "attention" : ""}>
              {x.calculated} / {x.declared ?? "—"}
            </td>
            <td>{x.warnings} dependencies</td>
            <td>
              {x.status === "DRAFT" && (
                <button className="link" onClick={() => open(x)}>
                  Edit draft
                </button>
              )}{" "}
              <button className="secondary" onClick={() => show(x)}>
                View plan
              </button>
            </td>
          </tr>
        ),
      )}
      {edit !== undefined && (
        <VersionForm
          program={edit?.program ?? program}
          source={edit ?? undefined}
          edit={!!edit}
          close={() => open(undefined)}
        />
      )}
    </>
  );
}
export function Catalog() {
  const [tab, set] = useState("Programs"),
    [program, pick] = useState("");
  return (
    <section className="panel">
      <div className="tabs">
        {["Programs", "Courses", "Curricula"].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              pick("");
              set(t);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Programs" ? (
        <Programs
          versions={(id) => {
            pick(id);
            set("Curricula");
          }}
        />
      ) : tab === "Courses" ? (
        <Courses />
      ) : (
        <Versions key={program} program={program} />
      )}
    </section>
  );
}
