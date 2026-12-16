import { useState } from "react";
import { usePortal } from "./context";
import { Modal, days, pretty } from "./components";
import type { Workspace } from "./api";
export const entities = {
  accounts: ["Account", "id name email kind program active password"],
  programs: ["Program", "id name"],
  courses: ["Course", "id name units prerequisite corequisite"],
  curricula: ["Curriculum", "id program name effective"],
  plan: ["Curriculum course", "curriculum course level_no semester"],
  sections: [
    "Section",
    "id curriculum academic_year level_no semester capacity active",
  ],
  meetings: ["Extra meeting", "offering weekday starts ends room"],
  offerings: [
    "Class assignment",
    "section_id course faculty weekday starts ends room",
  ],
};
export type Entity = keyof typeof entities;
export type Row = Record<string, string | number | boolean | null>;
export const labels: Record<string, string> = {
  id: "ID",
  kind: "Role",
  level_no: "Year level",
  section_id: "Section",
  academic_year: "School year start",
  effective: "Effective year",
  weekday: "Day",
  active: "Status",
  password: "Password",
};
const numeric = [
  "units",
  "capacity",
  "level_no",
  "semester",
  "academic_year",
  "effective",
  "weekday",
];
export function choices(d: Workspace): Record<string, [string, string][]> {
  const options = (rows: { id: string; name?: string }[]): [string, string][] =>
    rows.map((r) => [r.id, r.id + (r.name ? " · " + r.name : "")]);
  return {
    offering: d.offerings.map((o) => [
      o.id,
      o.section_id + " · " + o.course + " · " + o.instructor,
    ]),
    program: options(d.programs),
    kind: ["STUDENT", "FACULTY", "ADMIN"].map((s) => [s, pretty(s)]),
    curriculum: options(d.curricula),
    course: options(d.courses),
    faculty: options(
      d.accounts.filter((a) => a.kind === "FACULTY" && a.active),
    ),
    section_id: options(d.sections),
    prerequisite: options(d.courses),
    corequisite: options(d.courses),
    weekday: days.slice(1).map((day, i) => [String(i + 1), day]),
    active: [
      ["true", "Active"],
      ["false", "Inactive"],
    ],
    semester: [
      ["1", "First"],
      ["2", "Second"],
    ],
  };
}
export function Editor({
  entity,
  row,
  close,
}: {
  entity: Entity;
  row: Row;
  close: () => void;
}) {
  const { data, save, busy, error } = usePortal();
  const editing = !!row.id;
  const [role, setRole] = useState(row.kind || "STUDENT");
  const [remove, setRemove] = useState(false);
  const [attempt, setAttempt] = useState(false);
  const fields = entities[entity][1].split(" ");
  const options = choices(data);
  const url =
    entity === "accounts" ? "/admin/accounts" : "/admin/catalog/" + entity;
  async function submit(form: HTMLFormElement) {
    const body: Row = {
      id:
        row.id ||
        Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join(""),
    };
    for (const [key, input] of new FormData(form)) {
      const value = key === "password" ? String(input) : String(input).trim();
      body[key] = !value
        ? null
        : numeric.includes(key)
          ? Number(value)
          : key === "active"
            ? value === "true"
            : value;
    }
    setAttempt(true);
    if (await save(url, body, editing ? "PUT" : "POST")) close();
  }
  return (
    <Modal
      title={(editing ? "Edit " : "Add ") + entities[entity][0].toLowerCase()}
      close={close}
    >
      {remove ? (
        <div className="stack">
          <p>
            Remove this {entities[entity][0].toLowerCase()}? This action cannot
            be undone.
          </p>
          <button
            disabled={busy}
            className="danger"
            onClick={async () => {
              setAttempt(true);
              if (
                await save(
                  url + "/" + row.id,
                  undefined,
                  "DELETE",
                  "Record removed",
                )
              )
                close();
            }}
          >
            Confirm removal
          </button>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(e.currentTarget);
          }}
        >
          {fields.map((key) => {
            if (
              key === "program" &&
              entity === "accounts" &&
              role !== "STUDENT"
            )
              return null;
            const required =
              !["corequisite", "prerequisite"].includes(key) &&
              !(key === "password" && editing);
            const value = String(row[key] ?? (key === "active" ? "true" : ""));
            const type = numeric.includes(key)
              ? "number"
              : ["starts", "ends"].includes(key)
                ? "time"
                : ["email", "password"].includes(key)
                  ? key
                  : "text";
            return (
              <label key={key}>
                {labels[key] || pretty(key)}
                {!required && " (optional)"}
                {options[key] ? (
                  <select
                    name={key}
                    defaultValue={key === "kind" ? String(role) : value}
                    required={required}
                    onChange={
                      key === "kind"
                        ? (e) => setRole(e.target.value)
                        : undefined
                    }
                  >
                    <option value="">
                      {required ? "Choose an option" : "None"}
                    </option>
                    {options[key]
                      .filter(
                        ([v]) => !editing || key !== "kind" || v === row.kind,
                      )
                      .map(([v, l]) => (
                        <option key={v} value={v}>
                          {l}
                        </option>
                      ))}
                  </select>
                ) : (
                  <input
                    type={type}
                    readOnly={editing && key === "id"}
                    name={key}
                    min={type === "number" ? 1 : undefined}
                    minLength={type === "password" ? 12 : undefined}
                    maxLength={type === "password" ? 64 : undefined}
                    autoComplete={type === "password" ? "new-password" : "off"}
                    required={required}
                    defaultValue={value}
                  />
                )}
                {key === "password" && (
                  <small>
                    Use at least 12 characters.{" "}
                    {editing && "Leave blank to keep the existing password."}
                  </small>
                )}
              </label>
            );
          })}
          {attempt && error && <p role="alert">{error}</p>}
          <button disabled={busy} className="primary">
            Save {entities[entity][0].toLowerCase()}
          </button>
          {editing && entity !== "accounts" && (
            <button
              type="button"
              className="link"
              onClick={() => setRemove(true)}
            >
              Remove record
            </button>
          )}
        </form>
      )}
      {remove && attempt && error && <p role="alert">{error}</p>}
    </Modal>
  );
}
