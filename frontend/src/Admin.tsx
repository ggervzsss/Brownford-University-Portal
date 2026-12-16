import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { usePortal } from "./context";
import { Table, Status, days, stamp, pretty } from "./components";
import { Workload } from "./Academic";
import { Records, Grades, RequestForm } from "./StudentRecords";
import {
  type Row,
  type Entity,
  entities,
  labels,
  choices,
  Editor,
} from "./CatalogEditor";

export function Reviews({ compact = false }: { compact?: boolean }) {
  const { data: d, save, busy } = usePortal();
  const [filter, set] = useState("PENDING");
  const [query, search] = useState("");
  const list = d.enrollments.filter(
    (e) => (!filter || e.status === filter) && matches(e, query),
  );
  return (
    <div>
      {!compact && (
        <div className="filters">
          <SearchBox query={query} search={search} />
          <select
            aria-label="Filter status"
            value={filter}
            onChange={(e) => set(e.target.value)}
          >
            <option value="">All statuses</option>
            {["PENDING", "APPROVED", "DECLINED", "COMPLETED"].map((s) => (
              <option key={s} value={s}>
                {pretty(s)}
              </option>
            ))}
          </select>
        </div>
      )}
      {!list.length && (
        <p className="empty">No matching enrollment requests.</p>
      )}
      {list.slice(0, compact ? 4 : undefined).map((e) => (
        <div key={e.id} className="row review">
          <div>
            <strong>{e.student_name}</strong>
            <small>
              {e.student} · {e.section_id} · {stamp(e.created)}
            </small>
            <p>
              {d.registrations
                .filter((g) => g.enrollment === e.id)
                .map((g) => g.course)
                .join(", ")}
            </p>
          </div>
          {!compact && e.status === "PENDING" ? (
            <div className="row">
              <button
                className="secondary"
                disabled={busy}
                onClick={() =>
                  save(
                    "/admin/enrollments/" + e.id + "/DECLINED",
                    undefined,
                    "PUT",
                    "Request declined",
                  )
                }
              >
                Decline
              </button>
              <button
                className="primary"
                disabled={busy}
                onClick={() =>
                  save(
                    "/admin/enrollments/" + e.id + "/APPROVED",
                    undefined,
                    "PUT",
                    "Enrollment approved",
                  )
                }
              >
                Approve
              </button>
            </div>
          ) : (
            <Status value={e.status} />
          )}
        </div>
      ))}
    </div>
  );
}
function matches(item: object, query: string) {
  return Object.values(item)
    .join(" ")
    .toLowerCase()
    .includes(query.trim().toLowerCase());
}
function SearchBox({
  query,
  search,
}: {
  query: string;
  search: (q: string) => void;
}) {
  return (
    <label className="search">
      <Search size={18} />
      <input
        type="search"
        aria-label="Search records"
        placeholder="Search records"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
    </label>
  );
}
function Directory({ entity }: { entity: Entity }) {
  const { data } = usePortal();
  const [query, search] = useState("");
  const [row, edit] = useState<Row>();
  const [title, keys] = entities[entity];
  const fields = keys.split(" ").filter((f) => f !== "password");
  const list = (data[entity] as Row[]).filter((a) => matches(a, query));
  return (
    <section className="panel stack">
      <div className="filters">
        <SearchBox query={query} search={search} />
        <button className="primary" onClick={() => edit({})}>
          <Plus size={17} />
          Add {title.toLowerCase()}
        </button>
      </div>
      {list.length ? (
        <Table
          heads={[...fields.map((f) => labels[f] || pretty(f)), "Actions"]}
        >
          {list.map((r) => (
            <tr key={String(r.id)}>
              {fields.map((f) => (
                <td key={f}>
                  {f === "active" ? (
                    <Status value={r.active ? "ACTIVE" : "INACTIVE"} />
                  ) : f === "offering" ? (
                    choices(data).offering.find(([id]) => id === r[f])?.[1]
                  ) : f === "weekday" ? (
                    days[Number(r[f])]
                  ) : (
                    (r[f] ?? "—")
                  )}
                </td>
              ))}
              <td>
                <button className="link" onClick={() => edit(r)}>
                  Edit
                </button>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <p>No matching records.</p>
      )}
      {row && (
        <Editor entity={entity} row={row} close={() => edit(undefined)} />
      )}
    </section>
  );
}
const tabs = {
  programs: "Programs",
  courses: "Courses",
  curricula: "Curricula",
  plan: "Study plans",
  sections: "Sections",
  offerings: "Schedules",
  meetings: "Extra meetings",
};
function Catalog() {
  const [tab, set] = useState<Entity>("programs");
  return (
    <>
      <div className="tabs">
        {Object.entries(tabs).map(([key, title]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => set(key as Entity)}
          >
            {title}
          </button>
        ))}
      </div>
      <Directory entity={tab} key={tab} />
    </>
  );
}
function People() {
  const { save, busy } = usePortal();
  return (
    <div className="stack">
      <Directory entity="accounts" />
      <details className="panel">
        <summary>Send an announcement</summary>
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (
              await save(
                "/admin/announcements",
                Object.fromEntries(new FormData(form)),
                "POST",
                "Announcement sent",
              )
            )
              form.reset();
          }}
        >
          <label>
            Audience
            <select name="audience">
              <option value="STUDENT">Students</option>
              <option value="FACULTY">Faculty</option>
              <option value="ADMIN">Administrators</option>
            </select>
          </label>
          <label>
            Message
            <textarea required maxLength={300} name="message" />
          </label>
          <button className="primary" disabled={busy}>
            Send announcement
          </button>
        </form>
      </details>
    </div>
  );
}
export function Admin({ page }: { page: string }) {
  const { data } = usePortal();
  const [batch, setBatch] = useState(false);
  const students = data.accounts.filter((a) => a.kind === "STUDENT");
  const [id, set] = useState(students[0]?.id);
  const [query, search] = useState("");
  switch (page) {
    case "accounts":
      return <People />;
    case "catalog":
      return <Catalog />;
    case "workload":
      return <Workload />;
    case "enrollments":
      return (
        <>
          <div className="tabs">
            <button aria-pressed={!batch} onClick={() => setBatch(false)}>
              Review requests
            </button>
            <button aria-pressed={batch} onClick={() => setBatch(true)}>
              Batch enrollment
            </button>
          </div>
          {batch ? (
            <RequestForm batch />
          ) : (
            <section className="panel">
              <Reviews />
            </section>
          )}
        </>
      );
    case "records":
      return students.length ? (
        <div className="stack">
          <label>
            Student
            <select value={id} onChange={(e) => set(e.target.value)}>
              {students.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} · {a.id}
                </option>
              ))}
            </select>
          </label>
          <Records student={id} />
          <Grades key={id} student={id} />
        </div>
      ) : (
        <p>Add a student in People to begin.</p>
      );
    default:
      return (
        <section className="panel stack">
          <SearchBox query={query} search={search} />
          <Table heads={["Date", "Account", "Activity"]}>
            {data.events
              .filter((e) => matches(e, query))
              .map((e) => (
                <tr key={e.id}>
                  <td>{stamp(e.created)}</td>
                  <td>{e.actor}</td>
                  <td>{e.message}</td>
                </tr>
              ))}
          </Table>
        </section>
      );
  }
}
