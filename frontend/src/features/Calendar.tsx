import { useState } from "react";
import { Plus } from "lucide-react";
import { usePortal, keyOf, periodName, semesters } from "../context";
import type { Term } from "../api";
import { Modal, Status } from "../components";
import { Field, Select, Form, fields } from "../ui/Tools";
export const termOptions = semesters
  .slice(1)
  .map((s, i): [string, string] => [String(i + 1), s]);
export function Calendar() {
  const {
    data: { terms },
    save,
  } = usePortal();
  const [edit, open] = useState<Term | null>(),
    [policy, set] = useState(false);
  const allow = terms[0]?.allow_review;
  return (
    <div className="stack">
      <div className="row flex">
        <p>Enrollment and grading use these dates across all programs.</p>
        <button className="primary" onClick={() => open(null)}>
          <Plus size={18} />
          New term
        </button>
      </div>
      <section className="panel">
        {terms.map((t) => (
          <article className="record row" key={keyOf(t)}>
            <div>
              <h3>{periodName(t)}</h3>
              <p>
                {t.begins} to {t.finishes} · {t.minimum_units}–{t.maximum_units}{" "}
                units
              </p>
            </div>
            <div>
              Enrollment{" "}
              <small>
                {t.opens} to {t.closes}
              </small>
            </div>
            <div>
              Grades due<small>{t.grade_due}</small>
            </div>
            <Status
              value={
                t.closed
                  ? "CLOSED"
                  : t.selected
                    ? "CURRENT"
                    : t.accepting
                      ? "OPEN"
                      : "SCHEDULED"
              }
            />
            {!t.closed && (
              <button className="secondary" onClick={() => open(t)}>
                Edit
              </button>
            )}
          </article>
        ))}
      </section>
      <section className="panel">
        <h2>Prerequisite review</h2>
        <p className="note">
          The original catalog lists 11 prerequisites in the same semester as
          their dependent courses.{" "}
          {allow
            ? "Taking these pairs together is allowed."
            : "A prior pass or an authorized exception is required."}{" "}
          This setting only affects requirements marked for review.
        </p>
        <button className="link" onClick={() => set(true)}>
          Change review policy
        </button>
      </section>
      {policy && (
        <Modal title="Change review policy" close={() => set(false)}>
          <Form
            onSubmit={async (f) => {
              if (
                await save("/admin/concurrency-policy", {
                  allow_review: f.has("allow"),
                  reason: f.get("reason"),
                })
              )
                set(false);
            }}
          >
            <label className="check">
              <input type="checkbox" name="allow" defaultChecked={allow} />
              Allow concurrent study for review pairs
            </label>
            <Field name="reason" label="Reason for change" />
          </Form>
        </Modal>
      )}
      {edit !== undefined && (
        <Modal
          title={edit ? "Edit term" : "New term"}
          close={() => open(undefined)}
        >
          <Form
            onSubmit={async (f) => {
              if (
                await save(
                  "/admin/terms",
                  {
                    ...fields(f),
                    selected: f.has("selected"),
                    closed: f.has("closed"),
                  },
                  edit ? "PUT" : "POST",
                )
              )
                open(undefined);
            }}
          >
            <div className="pair">
              <Field
                label="Academic start year"
                name="academic_year"
                type="number"
                min={1900}
                max={2200}
                readOnly={!!edit}
                value={edit?.academic_year ?? new Date().getFullYear()}
              />
              <Select
                name="semester"
                label="Semester"
                value={edit?.semester}
                options={
                  edit
                    ? termOptions.filter((x) => +x[0] === edit.semester)
                    : termOptions
                }
              />
              {(
                ["begins", "finishes", "opens", "closes", "grade_due"] as const
              ).map((key, i) => (
                <Field
                  name={key}
                  label={
                    [
                      "Term starts",
                      "Term ends",
                      "Enrollment opens",
                      "Enrollment closes",
                      "Grades due",
                    ][i]
                  }
                  value={edit?.[key]}
                  key={key}
                  type="date"
                />
              ))}
              <Field
                name="minimum_units"
                label="Minimum units"
                type="number"
                min={1}
                value={edit?.minimum_units ?? 1}
              />
              <Field
                name="maximum_units"
                label="Maximum units"
                type="number"
                min={1}
                max={99}
                value={edit?.maximum_units ?? 30}
              />
            </div>
            <label className="check">
              <input
                type="checkbox"
                name="selected"
                defaultChecked={edit?.selected}
              />
              Set as current term
            </label>
            {edit && (
              <label className="check">
                <input type="checkbox" name="closed" />
                Close permanently and lock this term
              </label>
            )}
          </Form>
        </Modal>
      )}
    </div>
  );
}
