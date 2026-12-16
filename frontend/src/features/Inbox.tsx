import { useState } from "react";
import { Trash2, Megaphone } from "lucide-react";
import { usePortal, useRead, collect } from "../context";
import type { Inbox, Notice } from "../api";
import { pretty, stamp, Modal } from "../components";
import { Pending, Confirm, Form, fields, Select, useGrid } from "../ui/Tools";
import { Downloads } from "../ui/Downloads";
export function Notifications({ compact = false }: { compact?: boolean }) {
  const {
    save,
    data: { me },
  } = usePortal();
  const [page, go] = useState(1),
    [announce, set] = useState(false);
  const query = useRead<Inbox>(
    "/notices?dir=desc&size=" + (compact ? "5" : "20&page=" + page),
    30000,
  );
  const data = query.data;
  async function read(n: Notice) {
    if (n.seen || (await save("/notices/" + n.id, undefined, "PUT", "")))
      location.hash =
        "/" +
        n.page +
        (n.record_id ? "?id=" + encodeURIComponent(n.record_id) : "");
  }
  if (!data) return <Pending query={query} />;
  return (
    <section className={compact ? "" : "panel"}>
      {!compact && (
        <header className="actions">
          {me.kind === "ADMIN" && (
            <button className="primary" onClick={() => set(true)}>
              <Megaphone size={18} />
              Announcement
            </button>
          )}
          <button
            className="secondary"
            disabled={!data.unread}
            onClick={() =>
              save("/notices/all", undefined, "PUT", "All marked as read")
            }
          >
            Mark all as read
          </button>
          <Confirm
            label="Clear read"
            message="Remove all read notifications?"
            onConfirm={() => {
              go(1);
              void save("/notices/all", undefined, "DELETE");
            }}
          />
        </header>
      )}
      {!data.page.items.length && (
        <p className="empty">You’re all caught up.</p>
      )}
      {data.page.items.map((n) => (
        <div className="row" key={n.id}>
          <button className="notice" onClick={() => read(n)}>
            <i className={n.seen ? "" : "unread"} />
            <span>
              {!n.seen && <span className="sr">Unread · </span>}
              {n.message}
              <small>
                {pretty(n.category ?? n.page)} · {stamp(n.created)}
              </small>
            </span>
          </button>
          {!compact && (
            <button
              className="icon"
              aria-label="Remove notification"
              onClick={() =>
                save(
                  "/notices/" + n.id,
                  undefined,
                  "DELETE",
                  "Notification removed",
                )
              }
            >
              <Trash2 />
            </button>
          )}
        </div>
      ))}
      {!compact && (
        <footer className="row">
          <button disabled={page === 1} onClick={() => go(page - 1)}>
            Previous
          </button>
          <small>Page {page}</small>
          <button
            disabled={page * 20 >= data.page.total}
            onClick={() => go(page + 1)}
          >
            Next
          </button>
        </footer>
      )}
      {announce && (
        <Modal title="Send announcement" close={() => set(false)}>
          <Form
            label="Send to selected role"
            onSubmit={async (f) => {
              if (await save("/admin/announcements", fields(f), "POST"))
                set(false);
            }}
          >
            <Select
              label="Audience"
              name="audience"
              options={["STUDENT", "FACULTY", "ADMIN"]}
            />
            <label>
              Message
              <textarea name="message" rows={5} maxLength={300} required />
            </label>
          </Form>
        </Modal>
      )}
    </section>
  );
}
type EventRow = {
  id: string;
  actor: string;
  username: string;
  actor_role: string;
  created: string;
  message: string;
  category: string;
  entity: string;
  record_id: string;
  reason: string;
};
export function Activity() {
  const g = useGrid<EventRow>("/admin/events", "created", "desc");
  return (
    <section className="panel">
      <div className="tools">
        {g.search}
        {g.filter("actor_role", "Role", [
          "ADMIN",
          "STUDENT",
          "FACULTY",
          "SYSTEM",
        ])}
        {g.filter("category", "Action", [
          "ACCOUNT",
          "AUTH",
          "GRADE",
          "CORRECTION",
          "CREDIT",
          "ENROLLMENT",
          "CALENDAR",
          "PROGRAM",
          "CURRICULUM",
          "COURSE",
          "SECTION",
          "SCHEDULE",
          "ANNOUNCEMENT",
          "REPORT",
          "POLICY",
        ])}
        <Downloads
          title="Activity log"
          heads={[
            "Date",
            "Actor",
            "Role",
            "Action",
            "Record",
            "Change",
            "Reason",
          ]}
          rows={async () =>
            (await collect<EventRow>(g.path)).map((x) => [
              stamp(x.created),
              x.username ?? x.actor,
              x.actor_role,
              x.category,
              x.record_id,
              x.message,
              x.reason,
            ])
          }
        />
      </div>
      {g.render(
        {
          created: "When",
          username: "Actor",
          category: "Action",
          entity: "Record",
          _: "Change",
        },
        (x) => (
          <tr key={x.id}>
            <td>{stamp(x.created)}</td>
            <td>
              {x.username ?? x.actor}
              <small>{x.actor_role}</small>
            </td>
            <td>{x.category}</td>
            <td className="wrap">
              {x.entity}
              <small>{x.record_id}</small>
            </td>
            <td className="wrap">
              {x.message}
              <small>{x.reason}</small>
            </td>
          </tr>
        ),
      )}
    </section>
  );
}
