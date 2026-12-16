import { useState, type ReactNode, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import { params, keyOf, periodName, usePortal, useRead } from "../context";
import type { Page } from "../api";
import { Modal } from "../components";
export type Close = { close: () => void };
export function Form({
  children,
  onSubmit,
  label = "Save changes",
}: {
  children: ReactNode;
  onSubmit: (f: FormData) => void;
  label?: string;
}) {
  const { busy, error } = usePortal();
  function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit(new FormData(e.currentTarget));
  }
  return (
    <form className="stack" onSubmit={send}>
      {children}
      {error && <div role="alert">{error}</div>}
      <button className="primary" disabled={busy}>
        {busy ? "Saving…" : label}
      </button>
    </form>
  );
}
export const fields = (f: FormData) => Object.fromEntries(f.entries());
export function Field({
  name,
  label,
  value,
  type = "text",
  optional = false,
  min,
  max,
  readOnly,
  pattern,
}: {
  name: string;
  label: string;
  value?: string | number | null;
  type?: string;
  optional?: boolean;
  min?: number;
  max?: number;
  readOnly?: boolean;
  pattern?: string;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value ?? ""}
        required={!optional}
        readOnly={readOnly}
        pattern={pattern}
        min={min}
        max={max}
        minLength={type === "password" ? 12 : undefined}
        maxLength={type === "password" ? 64 : undefined}
        autoComplete={type === "password" ? "new-password" : undefined}
      />
    </label>
  );
}
export type Choice = string | [string, string];
export function Select({
  name,
  label,
  options,
  value,
  onChange,
  empty,
  optional,
}: {
  name: string;
  label: string;
  options: Choice[];
  value?: string | number | null;
  onChange?: (v: string) => void;
  empty?: string;
  optional?: boolean;
}) {
  return (
    <label>
      {label}
      <select
        key={onChange ? name : name + options.length}
        name={name}
        required={!optional}
        {...(onChange
          ? { value: value ?? "", onChange: (e) => onChange(e.target.value) }
          : { defaultValue: value ?? "" })}
      >
        {empty && <option value="">{empty}</option>}
        {options.map((o) => {
          const [key, text] = typeof o === "string" ? [o, o] : o;
          return (
            <option key={key} value={key}>
              {text}
            </option>
          );
        })}
      </select>
    </label>
  );
}
export function PeriodPicker() {
  const { data, period, setPeriod } = usePortal();
  return data.terms.length ? (
    <Select
      name="period"
      label="Academic period"
      options={data.terms.map((t) => [
        keyOf(t),
        periodName(t) + (t.closed ? " · Closed" : ""),
      ])}
      value={period && keyOf(period)}
      onChange={(v) => setPeriod(data.terms.find((t) => keyOf(t) === v)!)}
    />
  ) : (
    <p>No academic periods yet.</p>
  );
}
export function Pending({
  query,
}: {
  query: { error: Error | null; refetch: () => unknown };
}) {
  return query.error ? (
    <div role="alert">
      {query.error.message}{" "}
      <button className="link" onClick={() => query.refetch()}>
        Try again
      </button>
    </div>
  ) : (
    <div className="skeleton" aria-label="Loading records" role="status">
      <i />
      <i />
      <i />
    </div>
  );
}
export function Stats({ values }: { values: Record<string, ReactNode> }) {
  return (
    <dl className="stats">
      {Object.entries(values).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Confirm({
  label,
  message,
  onConfirm,
  danger = false,
}: {
  label: string;
  message: string;
  onConfirm: () => void;
  danger?: boolean;
}) {
  const [open, set] = useState(false);
  return (
    <>
      <button
        type="button"
        className={danger ? "danger" : "secondary"}
        onClick={() => set(true)}
      >
        {label}
      </button>
      {open && (
        <Modal title={label} close={() => set(false)}>
          <p>{message}</p>
          <div className="actions">
            <button
              className={danger ? "danger" : "primary"}
              onClick={() => {
                set(false);
                onConfirm();
              }}
            >
              Confirm
            </button>
            <button type="button" onClick={() => set(false)}>
              Cancel
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
export function useGrid<T>(base: string, sort: string, dir = "asc", size = 15) {
  const [options, change] = useState<Record<string, string>>({ sort, dir });
  const [page, go] = useState(1);
  function set(key: string, v: string) {
    go(1);
    change((old) => ({ ...old, [key]: v }));
  }
  const path = params(base, options);
  const query = useRead<Page<T>>(params(path, { size, page }));
  function order(field: string) {
    go(1);
    change({
      ...options,
      sort: field,
      dir: options.sort === field && options.dir === "asc" ? "desc" : "asc",
    });
  }
  const search = (
    <label className="search">
      <Search size={18} />
      <input
        aria-label="Search records"
        type="search"
        placeholder="Search records"
        value={options.q ?? ""}
        onChange={(e) => set("q", e.target.value)}
      />
    </label>
  );
  function filter(key: string, label: string, items: Choice[]) {
    return (
      <Select
        name={key}
        label={label}
        optional
        options={items}
        value={options[key] ?? ""}
        onChange={(v) => set(key, v)}
        empty="All"
      />
    );
  }
  const data = query.data;
  const pager =
    data && data.total > size ? (
      <footer className="row pager">
        <small>
          {(page - 1) * size + 1}–{Math.min(page * size, data.total)} of{" "}
          {data.total}
        </small>
        <div className="actions">
          <button
            aria-label="Previous page"
            disabled={page === 1}
            className="icon"
            onClick={() => go(page - 1)}
          >
            <ChevronLeft />
          </button>
          <button
            aria-label="Next page"
            disabled={page * size >= data.total}
            className="icon"
            onClick={() => go(page + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </footer>
    ) : null;
  function render(
    headers: Record<string, string>,
    row: (item: T) => ReactNode,
    empty = "No matching records. Try changing your filters.",
  ) {
    return !data ? (
      <Pending query={query} />
    ) : !data.items.length ? (
      <p className="empty">{empty}</p>
    ) : (
      <>
        <div
          className="table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Records"
        >
          <table>
            <thead>
              <tr>
                {Object.entries(headers).map(([field, label]) => (
                  <th
                    key={field}
                    aria-sort={
                      options.sort === field
                        ? options.dir === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                  >
                    {field.startsWith("_") ? (
                      label
                    ) : (
                      <button onClick={() => order(field)}>
                        {label}
                        {options.sort === field &&
                          (options.dir === "asc" ? (
                            <ArrowUp size={14} />
                          ) : (
                            <ArrowDown size={14} />
                          ))}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>{data.items.map(row)}</tbody>
          </table>
        </div>
        {pager}
      </>
    );
  }
  return {
    query,
    options,
    set,
    path,
    render,
    search,
    filter,
    pager,
    items: data?.items ?? [],
  };
}
