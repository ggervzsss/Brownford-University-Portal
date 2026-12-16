import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
export function Brand() {
  return (
    <div className="brand">
      <img src="/images/logo-circle.webp" width="60" height="60" alt="" />
      <span>
        Brownford<small>University</small>
      </span>
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="dialog-heading" onCancel={close}>
      <header className="row">
        <h2 id="dialog-heading">{title}</h2>
        <button aria-label="Close" className="icon" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Table({
  heads,
  children,
}: {
  heads: string[];
  children: ReactNode;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export const days = [
  "",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
export const stamp = (date: string) =>
  new Date(date).toLocaleString("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export const pretty = (s: string) =>
  s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
export function Status({ value }: { value: string }) {
  return <span className={"status " + value}>{pretty(value)}</span>;
}
