import { afterEach, describe, it, expect, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { Login } from "../src/Login";
import { Portal } from "../src/Portal";
import { request, type Account } from "../src/api";
import { accountSchema } from "../src/features/People";
import { rating, ScheduleList } from "../src/features/Teaching";
import { gradeRemark } from "../src/features/Records";
import { safeCell } from "../src/ui/Downloads";
import { Pending, useGrid } from "../src/ui/Tools";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("academic policy", () => {
  it.each([
    ["1.50", "1.75", "1.625", "1.63", "Passed"],
    ["5.00", "2.00", "3.500", "3.50", "Failed"],
    ["INC", "2.00", "INC", "INC", "Incomplete"],
    ["INC", "DRP", "DRP", "DRP", "Dropped"],
    ["1.00", "", "", "", "Pending"],
  ])("%s and %s", (a, b, c, d, e) => {
    expect(rating(a, b)).toEqual([c, d]);
    expect(gradeRemark(d)).toBe(e);
  });
  it("escapes spreadsheet expressions", () => {
    for (const s of ["=SUM(A1)", "-A1", " @example", "+A1", "\tname"])
      expect(safeCell(s)).toBe("'" + s);
    expect(safeCell("CS101")).toBe("CS101");
  });
});
it("validates email and username", () => {
  expect(
    accountSchema.safeParse({
      first_name: "Luca",
      last_name: "Flores",
      email: "bad",
      username: "no spaces",
    }).success,
  ).toBe(false);
});
it("toggles login password visibility", () => {
  render(<Login demo={false} refresh={async () => {}} />);
  fireEvent.click(screen.getByLabelText("Show password"));
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
});
it("announces session expiration on an unauthorized read", async () => {
  const expired = vi.fn();
  window.addEventListener("session-expired", expired, { once: true });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("{}", { status: 401 })),
  );
  await expect(request("/student/records")).rejects.toThrow("sign in");
  expect(expired).toHaveBeenCalled();
});
it("renders empty, loading and retry states", () => {
  const refetch = vi.fn();
  render(
    <>
      <ScheduleList slots={[]} />
      <Pending query={{ error: null, refetch }} />
      <Pending query={{ error: new Error("Offline"), refetch }} />
    </>,
  );
  expect(screen.getByText(/No meetings/)).toBeVisible();
  expect(screen.getByRole("status")).toBeVisible();
  fireEvent.click(screen.getByText("Try again"));
  expect(refetch).toHaveBeenCalled();
});
it("sorts and paginates with server query parameters", async () => {
  function Demo() {
    const g = useGrid<{ name: string }>("/test", "name", "asc", 1);
    return g.render({ name: "Name" }, (item) => (
      <tr key={item.name}>
        <td>{item.name}</td>
      </tr>
    ));
  }
  const read = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          items: [{ name: "Abby" }],
          page: 1,
          total: 2,
          size: 1,
        }),
      ),
  );
  vi.stubGlobal("fetch", read);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Demo />
    </QueryClientProvider>,
  );
  fireEvent.click(await screen.findByText("Name"));
  await screen.findByText("Abby");
  expect(read).toHaveBeenCalledWith(
    expect.stringContaining("dir=desc"),
    expect.anything(),
  );
  fireEvent.click(screen.getByLabelText("Next page"));
  expect(read).toHaveBeenCalledWith(
    expect.stringContaining("page=2"),
    expect.anything(),
  );
});
it.each(["STUDENT", "ADMIN", "FACULTY"])("limits navigation for %s", (kind) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise(() => {})),
  );
  vi.stubGlobal("matchMedia", () => ({
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const me = { id: "user", name: "User", kind } as Account;
  render(
    <MemoryRouter initialEntries={["/profile"]}>
      <QueryClientProvider client={new QueryClient()}>
        <Portal data={{ me, terms: [] }} refresh={async () => {}} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  expect(!!screen.queryByText("People")).toBe(kind === "ADMIN");
  expect(!!screen.queryByText("Grades")).toBe(kind === "STUDENT");
  expect(!!screen.queryByText("Grading sheet")).toBe(kind === "FACULTY");
});
