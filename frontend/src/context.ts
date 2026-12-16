import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { request, type Workspace, type Page, type Term } from "./api";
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
  period?: Term;
  setPeriod: (period: Term) => void;
}
export const Context = createContext<Actions | null>(null);
export function usePortal() {
  return useContext(Context)!;
}
export function useRead<T>(path: string | undefined, poll?: number) {
  return useQuery({
    queryKey: [path],
    enabled: !!path,
    queryFn: () => request<T>(path!),
    refetchInterval: poll,
  });
}
export function params(path: string, values: Record<string, string | number>) {
  const search = new URLSearchParams();
  Object.entries(values).forEach(([k, v]) => {
    if (v !== "") search.set(k, String(v));
  });
  return path + (path.includes("?") ? "&" : "?") + search.toString();
}
export async function collect<T>(path: string) {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const data = await request<Page<T>>(params(path, { size: 150, page }));
    rows.push(...data.items);
    if (!data.items.length || rows.length >= data.total) return rows;
  }
}
export function useList<T>(path?: string) {
  return useQuery({
    queryKey: ["options", path],
    enabled: !!path,
    queryFn: () => collect<T>(path!),
  });
}
export const semesters = [
  "",
  "First semester",
  "Second semester",
  "Summer",
  "Special term",
];
export const periodName = (s: Pick<Term, "academic_year" | "semester">) =>
  semesters[s.semester] + " · " + s.academic_year + "–" + (s.academic_year + 1);
export const keyOf = (s: Pick<Term, "academic_year" | "semester">) =>
  s.academic_year + "-" + s.semester;
