import { Home, Profile, Notifications } from "./Overview";
import { useState, useEffect, useRef } from "react";
import {
  Bell,
  Menu,
  CalendarDays,
  NotebookPen,
  BookOpen,
  Users,
  GraduationCap,
  LogOut,
  UserRound,
  LayoutDashboard,
  LibraryBig,
  ClipboardList,
  History,
  RefreshCw,
  BriefcaseBusiness,
  X,
  Check,
  Printer,
} from "lucide-react";
import { request, type Workspace } from "./api";
import { Brand, pretty } from "./components";
import { Context } from "./context";
import { Academic } from "./Academic";
import { Admin } from "./Admin";

const pages = {
  home: ["Overview", LayoutDashboard],
  schedule: ["Schedule", CalendarDays],
  enrollment: ["Enrollment", ClipboardList],
  grades: ["Grades", GraduationCap],
  classes: ["Class lists", Users],
  grading: ["Grading sheet", NotebookPen],
  workload: ["Workload", BriefcaseBusiness],
  accounts: ["People", Users],
  catalog: ["Academic catalog", LibraryBig],
  enrollments: ["Enrollments", ClipboardList],
  records: ["Student records", BookOpen],
  activity: ["Activity log", History],
  notifications: ["Notifications", Bell],
  profile: ["My profile", UserRound],
} as const;
type Page = keyof typeof pages;
const routes: Record<string, Page[]> = {
  STUDENT: ["enrollment", "schedule", "grades"],
  FACULTY: ["schedule", "classes", "grading", "workload"],
  ADMIN: [
    "enrollments",
    "accounts",
    "catalog",
    "records",
    "workload",
    "activity",
  ],
};
export function Portal({
  data,
  refresh,
}: {
  data: Workspace;
  refresh: () => Promise<void>;
}) {
  const { me } = data;
  const navigation: Page[] = [
    "home",
    ...routes[me.kind],
    "notifications",
    "profile",
  ];
  const [route, setRoute] = useState(location.hash.slice(1));
  const page = navigation.find((n) => n === route) ?? "home";
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const sidebar = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) sidebar.current?.querySelector("a")?.focus();
  }, [open]);
  const title = useRef<HTMLHeadingElement>(null);
  const unread = data.notices.filter((n) => !n.seen).length;
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 901px)");
    const closeDrawer = () => setOpen(false);
    desktop.addEventListener("change", closeDrawer);
    function changed() {
      setRoute(location.hash.slice(1));
      setOpen(false);
      setError("");
      window.scrollTo(0, 0);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("hashchange", changed);
    window.addEventListener("keydown", escape);
    return () => {
      desktop.removeEventListener("change", closeDrawer);
      window.removeEventListener("hashchange", changed);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  useEffect(() => {
    document.title = pages[page][0] + " · Brownford University";
    title.current?.focus({ preventScroll: true });
  }, [page]);
  useEffect(() => {
    const timer = setTimeout(() => setNotice(""), 3200);
    return () => clearTimeout(timer);
  }, [notice]);
  async function save(
    url: string,
    body?: unknown,
    method = "PUT",
    message = "Changes saved",
  ) {
    if (busy) return false;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (url) await request(url, method, body);
      await refresh();
      setNotice(message);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <Context.Provider value={{ data, save, busy, error }}>
      <div className="shell">
        {open && (
          <button
            aria-label="Close navigation"
            className="shade"
            onClick={() => setOpen(false)}
          />
        )}
        <aside ref={sidebar} className={open ? "open" : ""}>
          <Brand />
          <nav aria-label="Portal">
            {navigation.map((n) => {
              const [label, Icon] = pages[n];
              return (
                <a
                  key={n}
                  href={"#" + n}
                  aria-current={n === page ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  <Icon />
                  {label}
                  {n === "notifications" && !!unread && <b>{unread}</b>}
                </a>
              );
            })}
          </nav>
          <button
            className="logout"
            disabled={busy}
            onClick={() => {
              location.hash = "";
              void save("/logout", undefined, "POST");
            }}
          >
            <LogOut />
            Sign out
          </button>
        </aside>
        <main className="workspace" inert={open}>
          <header className="topbar row">
            <button
              className="icon menu"
              aria-label="Open navigation"
              aria-expanded={open}
              onClick={() => setOpen(true)}
            >
              <Menu />
            </button>
            <span>{pretty(me.kind)} portal</span>
            <div className="row">
              <button
                className="icon"
                disabled={busy}
                aria-label="Refresh records"
                onClick={() => save("", undefined, "GET", "Records refreshed")}
              >
                <RefreshCw className={busy ? "spin" : ""} />
              </button>
              <a
                className="icon bell"
                aria-label={"Notifications, " + unread + " unread"}
                href="#notifications"
              >
                <Bell />
                {!!unread && <i />}
              </a>
              <a className="identity" href="#profile">
                <span className="avatar">
                  {me.name
                    .split(" ")
                    .map((s) => s[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <span>
                  {me.name}
                  <small>{me.id}</small>
                </span>
              </a>
            </div>
          </header>
          <div className="content" key={page}>
            <div className="row heading">
              <h1 tabIndex={-1} ref={title}>
                {page === "home"
                  ? "Welcome, " + me.name.split(" ")[0]
                  : pages[page][0]}
              </h1>
              {page === "home" ? (
                <time>
                  {new Date().toLocaleDateString("en", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                  })}
                </time>
              ) : (
                !["profile", "notifications"].includes(page) && (
                  <button
                    className="icon"
                    aria-label="Print"
                    onClick={() => window.print()}
                  >
                    <Printer />
                  </button>
                )
              )}
            </div>
            {error && (
              <div role="alert" className="row">
                {error}
                <button aria-label="Dismiss" onClick={() => setError("")}>
                  <X />
                </button>
              </div>
            )}
            {page === "home" ? (
              <Home />
            ) : page === "profile" ? (
              <Profile />
            ) : page === "notifications" ? (
              <Notifications />
            ) : me.kind === "ADMIN" ? (
              <Admin page={page} />
            ) : (
              <Academic page={page} />
            )}
          </div>
        </main>
        {notice && (
          <div role="status" className="toast">
            <Check size={18} />
            {notice}
          </div>
        )}
      </div>
    </Context.Provider>
  );
}
