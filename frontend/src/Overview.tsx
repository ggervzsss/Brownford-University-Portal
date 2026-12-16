import { ChevronRight } from "lucide-react";
import { Schedule } from "./Academic";
import { Reviews } from "./Admin";
import { usePortal } from "./context";
import { pretty, stamp } from "./components";
export function Home() {
  const { data: d } = usePortal();
  const isAdmin = d.me.kind === "ADMIN",
    isStudent = d.me.kind === "STUDENT";
  const section = d.enrollments.find(
    (e) => e.status === "APPROVED",
  )?.section_id;
  const units = d.offerings
    .filter(
      (o) =>
        !isStudent ||
        d.registrations.some(
          (g) => g.status === "APPROVED" && g.offering === o.id,
        ),
    )
    .reduce(
      (n, o) => n + (d.courses.find((c) => c.id === o.course)?.units ?? 0),
      0,
    );
  const pending = d.enrollments.filter((e) => e.status === "PENDING").length;
  const heading = isAdmin
    ? pending + " pending " + (pending === 1 ? "request" : "requests")
    : isStudent
      ? section
        ? "Section " + section
        : pending
          ? "Awaiting approval"
          : "Plan your enrollment"
      : d.offerings.length + " assigned classes";
  const detail = isAdmin
    ? "Review enrollment requests from students."
    : isStudent
      ? section
        ? d.me.program + " · " + units + " enrolled units"
        : "View available courses and enrollment history."
      : units +
        " teaching units across " +
        new Set(d.offerings.map((o) => o.section_id)).size +
        " sections";
  return (
    <>
      <section className="banner">
        <h2>{heading}</h2>
        <p>{detail}</p>
        <a
          href={
            isAdmin ? "#enrollments" : isStudent ? "#enrollment" : "#classes"
          }
        >
          {isAdmin
            ? "Review requests"
            : isStudent
              ? "View enrollment"
              : "View class lists"}{" "}
          <ChevronRight size={17} />
        </a>
      </section>
      <div className="split">
        <section className="panel">
          <header className="row">
            <h2>{isAdmin ? "Enrollment queue" : "Weekly schedule"}</h2>
            <a href={isAdmin ? "#enrollments" : "#schedule"}>View all</a>
          </header>
          {isAdmin ? <Reviews compact /> : <Schedule compact />}
        </section>
        <section className="panel">
          <header className="row">
            <h2>Notifications</h2>
            <a href="#notifications">View all</a>
          </header>
          <Notifications compact />
        </section>
      </div>
    </>
  );
}

export function Notifications({ compact = false }) {
  const { data, save, busy } = usePortal();
  return (
    <div className={compact ? "" : "panel"}>
      {!compact && data.notices.some((n) => !n.seen) && (
        <button
          className="link"
          disabled={busy}
          onClick={() =>
            save("/notices/all", undefined, "PUT", "All marked as read")
          }
        >
          Mark all as read
        </button>
      )}
      {!data.notices.length && <p className="empty">No notifications yet.</p>}
      {data.notices.slice(0, compact ? 4 : 100).map((n) => (
        <button
          className="notice"
          key={n.id}
          onClick={async () => {
            if (
              n.seen ||
              (await save("/notices/" + n.id, undefined, "PUT", ""))
            )
              location.hash = n.page;
          }}
        >
          <i className={n.seen ? "" : "unread"} />
          <span>
            {n.message}
            <small>{stamp(n.created)}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
export function Profile() {
  const {
    data: { me },
    save,
    busy,
  } = usePortal();
  return (
    <div className="split">
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save(
            "/profile",
            Object.fromEntries(new FormData(e.currentTarget)),
          );
        }}
      >
        <h2>{me.name}</h2>
        <p>
          {me.email}
          <br />
          {pretty(me.kind)} · {me.id} {me.program}
        </p>
        <label>
          Mobile number
          <input
            name="phone"
            type="tel"
            maxLength={30}
            defaultValue={me.phone || ""}
          />
        </label>
        <label>
          Address
          <textarea
            name="address"
            rows={3}
            maxLength={240}
            defaultValue={me.address || ""}
          />
        </label>
        <button className="primary" disabled={busy}>
          Save profile
        </button>
      </form>
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          if (await save("/password", Object.fromEntries(new FormData(form))))
            form.reset();
        }}
      >
        <h2>Change password</h2>
        <label>
          Current password
          <input
            type="password"
            autoComplete="current-password"
            name="current"
            required
          />
        </label>
        <label>
          New password
          <input
            type="password"
            name="password"
            minLength={12}
            maxLength={64}
            autoComplete="new-password"
            required
          />
          <small>
            Use at least 12 characters. Changing your password signs you out on
            every device.
          </small>
        </label>
        <button className="secondary" disabled={busy}>
          Update password
        </button>
      </form>
    </div>
  );
}
