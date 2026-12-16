import { useState } from "react";
import { ArrowLeft, Plus, Trash2 } from "lucide-react";
import { Modal, Status, days, Table } from "../components";
import {
  useRead,
  useList,
  usePortal,
  periodName,
  keyOf,
  params,
} from "../context";
import type {
  Class,
  Section,
  Curriculum,
  Program,
  Slot,
  Enrollment,
  Account,
} from "../api";
import {
  Field,
  Select,
  Form,
  fields,
  useGrid,
  Confirm,
  PeriodPicker,
  Pending,
  type Close,
} from "../ui/Tools";
import { codes } from "./Catalog";
export function slotText(slot: Slot) {
  return (
    days[slot.weekday] +
    " · " +
    slot.starts +
    "–" +
    slot.ends +
    " · " +
    slot.room
  );
}
export function Week({ slots }: { slots: Slot[] }) {
  const groups = Array.from(
    {
      length: slots.some((x) => x.weekday > 6)
        ? 7
        : slots.some((x) => x.weekday === 6)
          ? 6
          : 5,
    },
    (_, i) => i + 1,
  );
  return (
    <div
      className="week"
      role="region"
      aria-label="Weekly timetable"
      tabIndex={0}
    >
      {groups.map((day) => (
        <section key={day}>
          <h3>{days[day]}</h3>
          {slots
            .filter((x) => x.weekday === day)
            .map((x) => (
              <article key={x.slot_id}>
                <small>
                  {x.starts}–{x.ends}
                </small>
                <strong>{x.course}</strong>
                <span>{x.section_id}</span>
                <small>{x.room}</small>
              </article>
            ))}
        </section>
      ))}
    </div>
  );
}
function SectionForm({ section: s, close }: { section?: Section } & Close) {
  const {
    save,
    data: { terms },
    period,
  } = usePortal();
  const curricula = useList<Curriculum>("/admin/catalog/curricula");
  return (
    <Modal title={s ? "Edit section" : "New section"} close={close}>
      <Form
        onSubmit={async (f) => {
          const [academic_year, semester] = String(f.get("period")).split("-");
          if (
            await save(
              "/admin/catalog/sections",
              {
                ...fields(f),
                academic_year,
                semester,
                active: f.has("active"),
                archived: f.has("archived"),
              },
              s ? "PUT" : "POST",
            )
          )
            close();
        }}
      >
        <Field name="id" label="Section code" value={s?.id} readOnly={!!s} />
        <Select
          label="Academic period"
          name="period"
          value={s ? keyOf(s) : period && keyOf(period)}
          options={terms
            .filter((t) => (s ? keyOf(t) === keyOf(s) : !t.closed))
            .map((t) => [keyOf(t), periodName(t)])}
        />
        <Select
          label="Curriculum"
          name="curriculum"
          empty="Choose version"
          value={s?.curriculum}
          options={codes(
            curricula.data?.filter((c) =>
              s ? s.curriculum === c.id : c.status !== "DRAFT",
            ),
          )}
        />
        <div className="pair">
          <Field
            name="level_no"
            type="number"
            value={s?.level_no ?? 1}
            min={1}
            max={8}
            readOnly={!!s}
            label="Year level"
          />
          <Field
            name="capacity"
            type="number"
            value={s?.capacity ?? 30}
            min={1}
            max={1000}
            label="Capacity"
          />
        </div>
        <label className="check">
          <input
            name="active"
            type="checkbox"
            defaultChecked={s?.active ?? true}
          />
          Open to enrollment
        </label>
        {s && (
          <label className="check">
            <input
              name="archived"
              type="checkbox"
              defaultChecked={s.archived}
            />
            Archive section
          </label>
        )}
      </Form>
    </Modal>
  );
}
function Meetings({
  section,
  item,
  slots,
  close,
}: { section: string; item: Class; slots: Slot[] } & Close) {
  const faculty = useList<Account>("/admin/accounts?kind=FACULTY&active=true");
  const { save } = usePortal();
  const [times, set] = useState<(Slot | undefined)[]>(
    slots.length ? slots : [undefined],
  );
  return (
    <Modal title={"Schedule " + item.course} close={close}>
      <Form
        label="Save schedule"
        onSubmit={async (f) => {
          const meetings = times.map((_, i) =>
            Object.fromEntries(
              ["weekday", "starts", "ends", "room"].map((k) => [
                k,
                f.get(k + i),
              ]),
            ),
          );
          if (
            await save("/admin/catalog/offerings", {
              section_id: section,
              course: item.course,
              faculty: f.get("faculty") || null,
              slots: meetings,
            })
          )
            close();
        }}
      >
        <p>
          {section} · {item.title}
        </p>
        <Select
          name="faculty"
          label="Instructor"
          value={item.faculty}
          options={(faculty.data ?? []).map((a) => [
            a.id,
            a.name + " · " + a.university_id,
          ])}
          optional
          empty="Unassigned"
        />
        {item.faculty && (
          <p className="callout">
            Reassignment clears unpublished work for this class. Published
            grades stay locked.
          </p>
        )}
        {times.map((slot, i) => (
          <fieldset key={slot?.slot_id ?? "new" + i}>
            <legend>Meeting {i + 1}</legend>
            <div className="pair">
              <Select
                name={"weekday" + i}
                label="Day"
                options={days.slice(1).map((d, j) => [String(j + 1), d])}
                value={slot?.weekday ?? 1}
              />
              <Field name={"room" + i} label="Room" value={slot?.room} />
              <Field
                name={"starts" + i}
                type="time"
                label="Starts"
                value={slot?.starts}
              />
              <Field
                name={"ends" + i}
                type="time"
                label="Ends"
                value={slot?.ends}
              />
            </div>
            {times.length > 1 && (
              <button
                type="button"
                className="link"
                onClick={() => set(times.filter((_, j) => j !== i))}
              >
                <Trash2 size={16} />
                Remove meeting
              </button>
            )}
          </fieldset>
        ))}
        <button
          type="button"
          className="link"
          onClick={() => set([...times, undefined])}
        >
          + Add meeting
        </button>
      </Form>
    </Modal>
  );
}
function Planner({ id, close }: { id: string } & Close) {
  const query = useRead<{ section: Section; classes: Class[]; slots: Slot[] }>(
    "/admin/catalog/sections/" + id,
  );
  const [edit, set] = useState<Class>();
  const { save } = usePortal();
  const g = useGrid<Enrollment>(
    "/admin/enrollments?section_id=" + id,
    "student_name",
  );
  if (!query.data) return <Pending query={query} />;
  const { section: s, classes, slots } = query.data;
  return (
    <div className="stack">
      <button className="link" onClick={close}>
        <ArrowLeft size={16} />
        All sections
      </button>
      <div className="row flex">
        <div>
          <h2>{id}</h2>
          <p>
            {periodName(s)} · {s.curriculum} · Year {s.level_no}
          </p>
        </div>
        <strong>
          {s.assigned} of {s.planned} staffed
        </strong>
      </div>
      <Table heads={["Course", "Instructor", "Meetings", "Status", ""]}>
        {classes.map((c) => (
          <tr key={c.course}>
            <td>
              <strong>{c.course}</strong>
              <small className="wrap">{c.title}</small>
            </td>
            <td>{c.instructor ?? "—"}</td>
            <td>
              {slots
                .filter((x) => x.course === c.course)
                .map((x) => (
                  <small key={x.slot_id}>{slotText(x)}</small>
                ))}
            </td>
            <td>
              <Status
                value={
                  c.staffed ? "ASSIGNED" : c.offering ? "PARTIAL" : "UNASSIGNED"
                }
              />
            </td>
            <td>
              {!s.closed && !s.archived && (
                <div className="actions">
                  <button className="secondary" onClick={() => set(c)}>
                    {c.offering ? "Edit" : "Assign"}
                  </button>
                  {c.offering && (
                    <Confirm
                      label="Remove"
                      message={"Remove all meetings for " + c.course + "?"}
                      onConfirm={() =>
                        save(
                          "/admin/catalog/offerings/" + c.offering,
                          undefined,
                          "DELETE",
                        )
                      }
                    />
                  )}
                </div>
              )}
            </td>
          </tr>
        ))}
      </Table>
      {edit && (
        <Meetings
          section={id}
          item={edit}
          slots={slots.filter((x) => x.course === edit.course)}
          close={() => set(undefined)}
        />
      )}
      <Week slots={slots} />
      <div className="row flex">
        <h2>
          Section roster · {s.occupied} of {s.capacity}
        </h2>
        <a href={"#/enrollments?section=" + id}>Manage enrollment</a>
      </div>
      {g.render(
        { student_name: "Student", status: "Status", created: "Requested" },
        (e) => (
          <tr key={e.id}>
            <td>
              {e.student_name}
              <small>{e.university_id}</small>
            </td>
            <td>
              <Status value={e.status} />
            </td>
            <td>{e.created.slice(0, 10)}</td>
          </tr>
        ),
        "No registrations for this section.",
      )}
    </div>
  );
}
export function Scheduling() {
  const { period } = usePortal();
  const programs = useList<Program>("/admin/catalog/programs");
  const [view, show] = useState(""),
    [edit, set] = useState<Section | null>();
  const g = useGrid<Section>(
    params("/admin/catalog/sections", {
      academic_year: period?.academic_year ?? "",
      semester: period?.semester ?? "",
    }),
    "id",
  );
  return (
    <section className="panel">
      {view ? (
        <Planner id={view} close={() => show("")} />
      ) : (
        <>
          <div className="tools">
            <PeriodPicker />
            {g.filter(
              "program",
              "Program",
              programs.data?.map((p) => p.id) ?? [],
            )}
            {g.search}
            <button className="primary" onClick={() => set(null)}>
              <Plus size={18} />
              New section
            </button>
          </div>
          {g.render(
            {
              id: "Section",
              program: "Curriculum",
              occupied: "Enrollment",
              _: "Staffing",
              _s: "Status",
              _a: "",
            },
            (s) => (
              <tr key={s.id}>
                <td>
                  <button className="link" onClick={() => show(s.id)}>
                    {s.id}
                  </button>
                  <small>Year {s.level_no}</small>
                </td>
                <td>{s.curriculum}</td>
                <td>
                  <progress
                    max={s.capacity}
                    value={s.occupied}
                    aria-label="Occupancy"
                  />
                  <small>
                    {s.occupied} / {s.capacity} · {s.capacity - s.occupied}{" "}
                    seats left
                  </small>
                </td>
                <td>
                  {s.assigned} of {s.planned} assigned
                </td>
                <td>
                  <Status
                    value={
                      s.archived
                        ? "ARCHIVED"
                        : s.closed
                          ? "CLOSED"
                          : s.active
                            ? "ACTIVE"
                            : "INACTIVE"
                    }
                  />
                </td>
                <td>
                  <div className="actions">
                    <button className="link" onClick={() => set(s)}>
                      Edit
                    </button>
                    <button className="secondary" onClick={() => show(s.id)}>
                      Schedule
                    </button>
                  </div>
                </td>
              </tr>
            ),
            "No sections for this period. Choose a different term or add a section.",
          )}
          {edit !== undefined && (
            <SectionForm
              section={edit ?? undefined}
              close={() => set(undefined)}
            />
          )}
        </>
      )}
    </section>
  );
}
