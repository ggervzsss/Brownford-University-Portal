import { useState } from "react";
import { Download } from "lucide-react";
import { request } from "../api";
import { usePortal } from "../context";
type Value = string | number | null | undefined;
type Rows = Value[][];
export const safeCell = (v: Value) => {
  const s = String(v ?? "");
  return /^[\s\p{Cc}]*[=+@-]|^[\t\r\n]/u.test(s) ? "'" + s : s;
};
export function Downloads({
  title,
  subtitle,
  heads,
  rows,
  card = false,
}: {
  title: string;
  subtitle?: string;
  heads: string[];
  rows: Rows | (() => Promise<Rows>);
  card?: boolean;
}) {
  const {
    data: { me },
  } = usePortal();
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  async function download(format: string) {
    set(true);
    fail("");
    try {
      const data = typeof rows === "function" ? await rows() : rows;
      if (!data.length) throw new Error("There are no records to download.");
      const file =
        "Brownford-" +
        title.replace(/[^a-z0-9]/gi, "-") +
        "." +
        format.toLowerCase();
      const stamp = new Date().toLocaleDateString("en", {
        dateStyle: "medium",
      });
      await request("/downloads", "POST", { title, format });
      const table = [heads, ...data].map((r) => r.map(safeCell));
      if (format === "CSV") {
        const content = table
          .map((row) =>
            row.map((v) => '"' + v.replaceAll('"', '""') + '"').join(","),
          )
          .join("\r\n");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8" }),
        );
        a.download = file;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      } else if (format === "XLSX") {
        const { default: write } = await import("write-excel-file/browser");
        await write(
          [
            ["Brownford University", title, subtitle ?? "", stamp],
            ...table,
          ].map((r, i) =>
            r.map((value) => ({
              value,
              type: String,
              fontWeight: i < 2 ? ("bold" as const) : undefined,
            })),
          ),
        ).toFile(file);
      } else {
        const [{ jsPDF }, { autoTable }] = await Promise.all([
          import("jspdf"),
          import("jspdf-autotable"),
        ]);
        const doc = new jsPDF({
          orientation: heads.length > 7 || card ? "landscape" : "portrait",
          format: card ? [100, 65] : "a4",
        });
        const width = doc.internal.pageSize.width;
        const image = new Image();
        image.src = "/images/logo-circle.png";
        await image.decode();
        doc.setFillColor(87, 31, 18);
        doc.rect(0, 0, width, card ? 16 : 25, "F");
        doc.addImage(
          image,
          "PNG",
          card ? 4 : 12,
          card ? 2 : 4,
          card ? 12 : 17,
          card ? 12 : 17,
        );
        doc
          .setFont("times", "bold")
          .setFontSize(card ? 14 : 22)
          .setTextColor(255, 251, 245)
          .text("Brownford University", card ? 19 : 34, card ? 10 : 15);
        doc
          .setTextColor(57, 25, 18)
          .setFontSize(card ? 10 : 16)
          .text(title, card ? 5 : 14, card ? 23 : 36);
        doc
          .setFont("helvetica", "normal")
          .setFontSize(card ? 8 : 10)
          .text(subtitle ?? me.name, card ? 5 : 14, card ? 29 : 43, {
            maxWidth: width - 24,
          });
        if (card) {
          data[0].forEach((v, i) =>
            doc.text(heads[i] + "   " + String(v ?? ""), 5, 36 + i * 6, {
              maxWidth: 90,
            }),
          );
          doc.text("Generated " + stamp, 5, 61);
        } else {
          autoTable(doc, {
            startY: 52,
            head: [heads],
            body: data.map((row) => row.map((x) => String(x ?? ""))),
            headStyles: { fillColor: [87, 31, 18] },
            alternateRowStyles: { fillColor: [248, 246, 241] },
            styles: { fontSize: 9, cellPadding: 2.4 },
            margin: { bottom: 22 },
          });
          for (let page = 1; page <= doc.getNumberOfPages(); page++) {
            doc.setPage(page);
            doc
              .setFontSize(9)
              .text(
                "Brownford University    /    " +
                  stamp +
                  "    /    " +
                  page +
                  " of " +
                  doc.getNumberOfPages(),
                14,
                doc.internal.pageSize.height - 10,
              );
          }
        }
        doc.save(file);
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      set(false);
    }
  }
  return (
    <div className="downloads">
      <Download size={16} />
      {(card ? ["PDF"] : ["PDF", "CSV", "XLSX"]).map((f) => (
        <button
          key={f}
          type="button"
          disabled={busy}
          aria-label={"Download " + title + " " + f}
          onClick={() => download(f)}
        >
          {f}
        </button>
      ))}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
