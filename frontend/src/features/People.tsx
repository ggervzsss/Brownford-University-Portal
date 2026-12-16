import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { UserPlus } from "lucide-react";
import { Modal, Status, stamp, pretty } from "../components";
import { usePortal, useList, useRead, collect } from "../context";
import type { Account, Curriculum, Program, Role } from "../api";
import { useGrid, Select, Field, type Close } from "../ui/Tools";
import { Downloads } from "../ui/Downloads";
import { termOptions } from "./Calendar";
const roles: Role[] = ["STUDENT", "FACULTY", "ADMIN"];
export const accountSchema = z.object({
  username: z
    .string()
    .regex(
      /^[A-Za-z0-9._-]{2,48}$/,
      "Use 2–48 letters, digits, periods, underscores or hyphens.",
    ),
  email: z.email("Enter a valid email address."),
  first_name: z.string().trim().min(1, "Enter a first name."),
  last_name: z.string().trim().min(1, "Enter a last name."),
});
export function DirectoryPicker({
  kind,
  value,
  onChange,
}: {
  kind: Role;
  value: string;
  onChange: (id: string) => void;
}) {
  const [search, set] = useState("");
  const people = useRead<import("../api").Page<Account>>(
    "/admin/accounts?kind=" +
      kind +
      "&q=" +
      encodeURIComponent(search) +
      "&size=50",
  );
  return (
    <div className="actions">
      <label>
        Find {kind.toLowerCase()}
        <input
          type="search"
          value={search}
          placeholder="Name or ID"
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <Select
        label="University account"
        name="account"
        empty="Choose an account"
        options={(people.data?.items ?? []).map((a) => [
          a.id,
          a.name + " · " + a.university_id,
        ])}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}
function AccountEditor({
  account: a,
  close,
  initial,
}: { account: Account | null; initial: Role } & Close) {
  const { save, busy, error } = usePortal();
  const [kind, role] = useState<Role>(a?.kind ?? initial),
    [program, choose] = useState(a?.program ?? "");
  const programs = useList<Program>(
    kind === "STUDENT" ? "/admin/catalog/programs" : undefined,
  );
  const curricula = useList<Curriculum>(
    program ? "/admin/catalog/curricula?program=" + program : undefined,
  );
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof accountSchema>>({
    resolver: zodResolver(accountSchema),
    defaultValues: {
      first_name: a?.first_name ?? a?.name.split(" ")[0],
      last_name: a?.last_name ?? a?.name.split(" ").slice(1).join(" "),
      username: a?.username,
      email: a?.email,
    },
  });
  return (
    <Modal
      title={a ? "Edit " + a.university_id : "Create account"}
      close={close}
    >
      <form
        className="stack"
        onSubmit={handleSubmit(async (identity, event) => {
          const f = new FormData(event!.target as HTMLFormElement);
          if (
            await save(
              "/admin/accounts",
              {
                ...Object.fromEntries(f),
                ...identity,
                id: a?.id,
                kind,
                active: f.has("active"),
                archived: f.has("archived"),
              },
              a ? "PUT" : "POST",
            )
          )
            close();
        })}
      >
        <div className="pair">
          {(["first_name", "last_name", "username", "email"] as const).map(
            (key, i) => (
              <label key={key}>
                {["First name", "Last name", "Username", "Email"][i]}
                <input
                  {...register(key)}
                  aria-invalid={!!errors[key]}
                  autoComplete="off"
                />
                {errors[key] && <span role="alert">{errors[key].message}</span>}
              </label>
            ),
          )}
          <Field
            label="Middle name"
            name="middle_name"
            value={a?.middle_name}
            optional
          />
          <Select
            name="kind"
            label="Role"
            options={roles}
            value={kind}
            onChange={(v) => role(v as Role)}
          />
          <Field
            name="password"
            type="password"
            label={a ? "Reset password (optional)" : "Initial password"}
            optional={!!a}
          />
          <Field label="Mobile number" name="phone" optional value={a?.phone} />
          <Field
            label="Birth date"
            name="birth_date"
            optional
            type="date"
            value={a?.birth_date}
          />
          <Field
            label="Gender (optional)"
            name="gender"
            optional
            value={a?.gender}
          />
        </div>
        <Field label="Address" name="address" optional value={a?.address} />
        {kind === "STUDENT" && (
          <fieldset className="pair">
            <legend>Academic placement</legend>
            <Select
              name="program"
              label="Program"
              options={(programs.data ?? []).map((x) => x.id)}
              value={program}
              empty="Choose program"
              onChange={choose}
            />
            <Select
              key={program}
              name="curriculum"
              label="Curriculum"
              options={(curricula.data ?? [])
                .filter((c) => c.status === "ACTIVE" || c.id === a?.curriculum)
                .map((x) => x.id)}
              value={program === a?.program ? a.curriculum : ""}
              empty="Match admission year"
              optional
            />
            <Field
              label="Admission year"
              name="admission"
              type="number"
              value={a?.admission ?? new Date().getFullYear()}
            />
            <Field
              label="Year level"
              name="level_no"
              type="number"
              min={1}
              max={8}
              value={a?.level_no ?? 1}
            />
            <Select
              name="semester"
              label="Semester"
              options={termOptions}
              value={a?.semester ?? 1}
            />
            <Select
              name="pathway"
              label="Pathway"
              options={["REGULAR", "TRANSFER", "RETURNING", "IRREGULAR"]}
              value={a?.pathway}
            />
          </fieldset>
        )}
        <label className="check">
          <input
            name="active"
            type="checkbox"
            defaultChecked={a?.active ?? true}
          />
          Active account
        </label>
        {a && (
          <>
            <label className="check">
              <input
                name="archived"
                type="checkbox"
                defaultChecked={a.archived}
              />
              Archive and disable access
            </label>
            <Field
              name="reason"
              label="Reason for reset, archive, transfer or role change"
              optional
            />
          </>
        )}
        <p>
          Passwords must be at least 12 characters. Resetting a password ends
          all existing sessions.
        </p>
        {error && <div role="alert">{error}</div>}
        <button className="primary" disabled={busy}>
          {a ? "Save account" : "Create account"}
        </button>
      </form>
    </Modal>
  );
}
export function People() {
  const g = useGrid<Account>("/admin/accounts", "name");
  const [edit, open] = useState<Account | null>(),
    [view, show] = useState<Account>();
  const kind = g.options.kind as Role | undefined;
  return (
    <section className="panel">
      <header className="row flex">
        <div className="tabs">
          {[
            ["", "All accounts"],
            ["STUDENT", "Students"],
            ["FACULTY", "Faculty"],
            ["ADMIN", "Administrators"],
          ].map(([key, text]) => (
            <button
              key={key}
              aria-pressed={(kind ?? "") === key}
              onClick={() => g.set("kind", key)}
            >
              {text}
            </button>
          ))}
        </div>
        <button className="primary" onClick={() => open(null)}>
          <UserPlus size={18} />
          Add account
        </button>
      </header>
      <div className="tools">
        {g.search}
        {g.filter("active", "Access", [
          ["true", "Active"],
          ["false", "Inactive"],
        ])}
        {g.filter("archived", "Archive", [
          ["false", "Current"],
          ["true", "Archived"],
        ])}
        <Downloads
          title={kind ? pretty(kind) + " directory" : "User management"}
          heads={[
            "ID",
            "Name",
            "Username",
            "Email",
            "Role",
            "Program",
            "Access",
          ]}
          rows={async () =>
            (await collect<Account>(g.path)).map((a) => [
              a.university_id,
              a.name,
              a.username,
              a.email,
              a.kind,
              a.program,
              a.active ? "Active" : "Inactive",
            ])
          }
        />
      </div>
      {g.render(
        {
          name: "Name",
          university_id: "University ID",
          kind: "Role",
          program: "Program",
          active: "Status",
          last_login: "Last sign-in",
          _: "",
        },
        (a) => (
          <tr key={a.id}>
            <td>
              <button className="link" onClick={() => show(a)}>
                {a.name}
              </button>
              <small>{a.email}</small>
            </td>
            <td>{a.university_id}</td>
            <td>{pretty(a.kind)}</td>
            <td>{a.program ?? "—"}</td>
            <td>
              <Status
                value={
                  a.archived ? "ARCHIVED" : a.active ? "ACTIVE" : "INACTIVE"
                }
              />
            </td>
            <td>{a.last_login ? stamp(a.last_login) : "Never"}</td>
            <td>
              <button className="link" onClick={() => open(a)}>
                Edit
              </button>
            </td>
          </tr>
        ),
      )}
      {edit !== undefined && (
        <AccountEditor
          account={edit}
          initial={kind ?? "STUDENT"}
          close={() => open(undefined)}
        />
      )}
      {view && (
        <Modal title={view.name} close={() => show(undefined)}>
          <div className="stack">
            <p>
              {view.university_id} · {view.username}
              <br />
              {view.email}
              <br />
              {view.phone} {view.address}
            </p>
            {view.kind === "STUDENT" && (
              <>
                <p>
                  {view.curriculum} · Year {view.level_no} ·{" "}
                  {view.section_id ?? "No section"}
                </p>
                <a href={"#/records?id=" + view.id}>View academic record</a>
              </>
            )}
            {view.kind === "FACULTY" && (
              <a href={"#/workload?id=" + view.id}>View teaching workload</a>
            )}
            {view.kind !== "ADMIN" && view.active && (
              <Downloads
                card
                title={pretty(view.kind) + " identification"}
                subtitle={view.name}
                heads={["University ID", "Program / role", "Email"]}
                rows={[
                  [view.university_id, view.program ?? view.kind, view.email],
                ]}
              />
            )}
            <button
              className="primary"
              onClick={() => {
                show(undefined);
                open(view);
              }}
            >
              Edit account
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
