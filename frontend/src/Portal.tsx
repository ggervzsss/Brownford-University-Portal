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
import { useLocation } from "react-router-dom";
import { useRead, keyOf } from "./context";
import type { Inbox } from "./api";
import { Notifications, Activity } from "./features/Inbox";
import { Home } from "./features/Home";
import { Profile } from "./features/Profile";
import { People } from "./features/People";
import { Catalog } from "./features/Catalog";
import { Scheduling } from "./features/Scheduling";
import { EnrollmentPage } from "./features/Enrollment";
import { Records } from "./features/Records";
import { Teaching, Corrections } from "./features/Teaching";
import { Calendar } from "./features/Calendar";
import { CalendarRange, FilePenLine, CalendarClock } from "lucide-react";

const pages = {
  calendar: ["Academic terms", CalendarRange],
  scheduling: ["Sections & schedules", CalendarClock],
  corrections: ["Grade corrections", FilePenLine],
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
  FACULTY: ["schedule", "classes", "grading", "corrections", "workload"],
  ADMIN: [
    "enrollments",
    "accounts",
    "catalog",
    "calendar",
    "scheduling",
    "corrections",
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
  const route = useLocation().pathname.replace(/^\//, "");
  const [periodKey, choose] = useState("");
  const queryPeriod = new URLSearchParams(useLocation().search).get("period");
  useEffect(() => {
    if (queryPeriod) choose(queryPeriod);
  }, [queryPeriod]);
  const period =
    data.terms.find((t) => keyOf(t) === periodKey) ??
    data.terms.find((t) => t.selected) ??
    data.terms[0];
  const [inbox, toggle] = useState(false);
  const notices = useRead<Inbox>("/notices?dir=desc&size=5", 30000);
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
  const unread = notices.data?.unread ?? 0;
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 901px)");
    const closeDrawer = () => setOpen(false);
    desktop.addEventListener("change", closeDrawer);
    function changed() {
      toggle(false);
      setOpen(false);
      setError("");
      window.scrollTo(0, 0);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        toggle(false);
      }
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
    <Context.Provider
      value={{
        data,
        save,
        busy,
        error,
        period,
        setPeriod: (t) => choose(keyOf(t)),
      }}
    >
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
                  href={"#/" + n}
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
              <div className="bell-wrap">
                <button
                  className="icon bell"
                  aria-expanded={inbox}
                  aria-label={"Notifications, " + unread + " unread"}
                  onClick={() => toggle(!inbox)}
                >
                  <Bell />
                  {unread > 0 && <i />}
                </button>
                {inbox && (
                  <section
                    className="panel popover"
                    aria-label="Recent notifications"
                  >
                    <header className="row">
                      <h2>Notifications</h2>
                      <button
                        className="icon"
                        onClick={() => toggle(false)}
                        aria-label="Close notifications"
                      >
                        <X />
                      </button>
                    </header>
                    <Notifications compact />
                    <a href="#/notifications" onClick={() => toggle(false)}>
                      View notification center
                    </a>
                  </section>
                )}
              </div>
              <a className="identity" href="#/profile">
                <span className="avatar">
                  {me.name
                    .split(" ")
                    .map((s) => s[0])
                    .slice(0, 2)
                    .join("")}
                </span>
                <span>
                  {me.name}
                  <small>{me.university_id}</small>
                </span>
              </a>
            </div>
          </header>
          <div className="content" key={page}>
            <div className="row heading">
              <h1 tabIndex={-1} ref={title}>
                {page === "home"
                  ? "Welcome, " + (me.first_name || me.name.split(" ")[0])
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
                <button
                  className="icon"
                  aria-label="Print"
                  onClick={() => window.print()}
                >
                  <Printer />
                </button>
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
            ) : page === "accounts" ? (
              <People />
            ) : page === "catalog" ? (
              <Catalog />
            ) : page === "calendar" ? (
              <Calendar />
            ) : page === "scheduling" ? (
              <Scheduling />
            ) : page === "enrollment" || page === "enrollments" ? (
              <EnrollmentPage />
            ) : page === "records" || page === "grades" ? (
              <Records />
            ) : page === "activity" ? (
              <Activity />
            ) : page === "corrections" ? (
              <Corrections />
            ) : (
              <Teaching mode={page} />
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
