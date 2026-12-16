export type Role = "ADMIN" | "STUDENT" | "FACULTY";
export type Account = {
  id: string;
  username: string;
  university_id: string;
  name: string;
  first_name: string;
  last_name: string;
  middle_name: string;
  birth_date: string;
  gender: string;
  email: string;
  phone: string;
  address: string;
  kind: Role;
  program: string;
  curriculum: string;
  level_no: number;
  semester: number;
  section_id: string;
  admission: number;
  pathway: string;
  last_login: string;
  archived: boolean;
  active: boolean;
};
export type Term = {
  academic_year: number;
  semester: number;
  begins: string;
  finishes: string;
  opens: string;
  closes: string;
  grade_due: string;
  selected: boolean;
  closed: boolean;
  allow_review: boolean;
  accepting: boolean;
  minimum_units: number;
  maximum_units: number;
};
export type Page<T> = { items: T[]; total: number; page: number; size: number };
export type Notice = {
  id: string;
  seen: boolean;
  created: string;
  message: string;
  page: string;
  record_id: string;
  category: string;
};
export type Inbox = { page: Page<Notice>; unread: number };
export type Workspace = { me: Account; terms: Term[] };
export type Named = { id: string; name: string; status: string };
export type Program = Named & {
  duration: number;
  required_units: number;
  versions: number;
};
export type Course = Named & { units: number };
export type Curriculum = Named & {
  program: string;
  effective: number;
  description: string;
  declared: number;
  calculated: number;
  warnings: number;
};
export type Rule = {
  needed: string;
  kind: string;
  course: string;
  allow_review: boolean;
};
export type Assignment = {
  id: string;
  course: string;
  level_no: number;
  semester: number;
  title: string;
  units: number;
  mandatory: boolean;
  curriculum: string;
};
export type Plan = { courses: Assignment[]; rules: Rule[] };
export type Section = {
  id: string;
  program: string;
  curriculum: string;
  level_no: number;
  academic_year: number;
  semester: number;
  active: boolean;
  closed: boolean;
  archived: boolean;
  occupied: number;
  capacity: number;
  planned: number;
  assigned: number;
  accepting: boolean;
};
export type Class = Assignment & {
  offering: string;
  section_id: string;
  faculty: string;
  instructor: string;
  staffed: boolean;
  enrolled: number;
  outstanding: number;
};
export type Slot = {
  offering_id: string;
  slot_id: string;
  course: string;
  section_id: string;
  weekday: number;
  starts: string;
  ends: string;
  room: string;
};
export type Load = { courses: Class[]; slots: Slot[]; students: number };
export type Enrollment = Pick<
  Section,
  "academic_year" | "semester" | "curriculum" | "level_no" | "program" | "id"
> & {
  section_id: string;
  student: string;
  university_id: string;
  student_name: string;
  status: string;
  reason: string;
  override_reason: string;
  created: string;
};
export type Options = { courses: Class[]; slots: Slot[]; rules: Rule[] };
export type Grade = {
  id: string;
  title: string;
  course: string;
  units: number;
  midterm: string;
  finals: string;
  result: string;
  academic_year: number;
  semester: number;
  section_id: string;
  instructor: string;
  published_at: string;
};
export type Metrics = {
  gpa: number | null;
  unweighted: number | null;
  attempted: number;
  earned: number;
  failed: number;
  standing: string;
};
export type Transcript = {
  periods: Record<string, Metrics>;
  cumulative: Metrics;
  credits: Pick<Grade, "course" | "units" | "title">[];
  history: Grade[];
  remaining: number;
  target: number;
  progress: number;
  eligible: boolean;
  completed: string[];
  next: string | null;
};
export type Roster = Pick<
  Account,
  "name" | "email" | "phone" | "university_id"
> &
  Pick<Grade, "id" | "midterm" | "finals" | "result" | "published_at"> & {
    revision: number;
    status: string;
    grade_state: string;
    encoded_at: string;
    original_encoder: boolean;
  };

export type Session = { token: string; authenticated: boolean; demo: boolean };
let token = "";
export async function session() {
  const result = await request<Session>("/session");
  token = result.token;
  return result;
}
export async function request<T = void>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const form = body instanceof URLSearchParams;
  const res = await fetch("/api" + path, {
    method,
    headers: {
      "X-CSRF-TOKEN": token,
      ...(form ? {} : { "Content-Type": "application/json" }),
    },
    body: form ? body : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    if (
      res.status === 403 &&
      path !== "/login" &&
      method !== "GET" &&
      !(await session()).authenticated
    ) {
      window.dispatchEvent(new Event("session-expired"));
      throw new Error("Please sign in again.");
    }
    if (res.status === 429)
      throw new Error(
        "Too many attempts. Wait one minute before trying again.",
      );
    if (path === "/login" && res.status === 401)
      throw new Error("Check your ID or email and password, then try again.");
    if (res.status === 401 || (res.status === 403 && path === "/login")) {
      window.dispatchEvent(new Event("session-expired"));
      throw new Error("Please sign in again.");
    }
    throw new Error(
      json?.detail ||
        (res.status === 404
          ? "This record is no longer available."
          : "Could not complete your request. Please try again."),
    );
  }
  return json;
}
