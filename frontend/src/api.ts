export type Role = "STUDENT" | "ADMIN" | "FACULTY";
export type Account = {
  id: string;
  name: string;
  email: string;
  kind: Role;
  phone: string | null;
  address: string | null;
  program: string | null;
  active: boolean;
};
export type Program = { id: string; name: string };
export type Course = Program & {
  units: number;
  prerequisite: string | null;
  corequisite: string | null;
};
export type Curriculum = Program & { program: string; effective: number };
export type Plan = {
  id: string;
  curriculum: string;
  level_no: number;
  semester: number;
  course: string;
};
export type Section = Omit<Plan, "course"> & {
  academic_year: number;
  active: boolean;
  capacity: number;
  occupied: number;
  program: string;
};
export type Offering = {
  id: string;
  course: string;
  section_id: string;
  instructor: string;
  faculty: string;
  room: string;
  weekday: number;
  starts: string;
  ends: string;
};
export type Meeting = Pick<
  Offering,
  "id" | "weekday" | "starts" | "ends" | "room"
> & { offering: string };
export type Enrollment = {
  id: string;
  student: string;
  student_name: string;
  section_id: string;
  created: string;
  status: "PENDING" | "APPROVED" | "DECLINED" | "COMPLETED";
};
export type Registration = Omit<Enrollment, "created"> & {
  offering: string;
  course: string;
  enrollment: string;
  midterm: string | null;
  finals: string | null;
  result: string | null;
};
export type Notice = {
  id: string;
  message: string;
  created: string;
  page: string;
  seen: boolean;
};
export type Workspace = {
  me: Account;
  accounts: Account[];
  programs: Program[];
  courses: Course[];
  curricula: Curriculum[];
  plan: Plan[];
  sections: Section[];
  offerings: Offering[];
  meetings: Meeting[];
  enrollments: Enrollment[];
  registrations: Registration[];
  notices: Notice[];
  events: { id: string; actor: string; message: string; created: string }[];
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
    if (path === "/login" && res.status === 401)
      throw new Error("Check your ID or email and password, then try again.");
    if (res.status === 401 || res.status === 403) {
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
