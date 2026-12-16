import { createContext, useContext } from "react";
import type { Workspace, Section } from "./api";
export interface Actions {
  data: Workspace;
  save: (
    url: string,
    body?: unknown,
    method?: string,
    message?: string,
  ) => Promise<boolean>;
  busy: boolean;
  error: string;
}
export const Context = createContext<Actions | null>(null);
export function usePortal() {
  return useContext(Context)!;
}
export function term(s: Section) {
  return (
    "Year " +
    s.level_no +
    " · Semester " +
    s.semester +
    " · " +
    s.academic_year +
    "–" +
    (s.academic_year + 1)
  );
}
export function classes(d: Workspace) {
  return d.me.kind === "STUDENT"
    ? d.offerings.filter((o) =>
        d.registrations.some(
          (g) => g.offering === o.id && g.status === "APPROVED",
        ),
      )
    : d.offerings;
}
