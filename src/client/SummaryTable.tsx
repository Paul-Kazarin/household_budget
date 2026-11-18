import { useEffect, useRef, type CSSProperties } from "react";

export type SummaryRow = {
  category: string;
  month: string;
  kind: "expense" | "income";
  total_cents: number;
};

const UNCATEGORIZED = "Uncategorized";
export const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const fmt = (cents: number) => (cents / 100).toFixed(2);

const linkButton: CSSProperties = {
  background: "none",
  border: "none",
  padding: 0,
  font: "inherit",
  color: "inherit",
  cursor: "pointer",
  textDecoration: "underline dotted",
};
// The first column stays in place while the month columns scroll sideways.
const frozen: CSSProperties = {
  position: "sticky",
  left: 0,
  zIndex: 1,
  background: "white",
  minWidth: 150,
  borderRight: "1px solid #ccc",
};
const th = (align: "left" | "right", first = false): CSSProperties => ({
  textAlign: align,
  padding: "6px 10px",
  borderBottom: "1px solid #999",
  whiteSpace: "nowrap",
  minWidth: first ? undefined : 90,
  ...(first ? frozen : {}),
});
const td = (align: "left" | "right", value?: number, first = false): CSSProperties => ({
  textAlign: align,
  padding: "4px 10px",
  borderBottom: "1px solid #eee",
  whiteSpace: "nowrap",
  color: value !== undefined && value < 0 ? "#b00020" : undefined,
  ...(first ? frozen : {}),
});

export function SummaryTable({
  title,
  rows,
  months,
  onSelect,
}: {
  title: string;
  rows: SummaryRow[];
  months: string[];
  onSelect: (category: string | null, month: string) => void;
}) {
  const names = [...new Set(rows.map((r) => r.category))].sort((a, b) =>
    a === UNCATEGORIZED ? 1 : b === UNCATEGORIZED ? -1 : a.localeCompare(b)
  );
  const cell = new Map(rows.map((r) => [`${r.category}|${r.month}`, r.total_cents]));
  const monthTotal = (m: string) =>
    rows.filter((r) => r.month === m).reduce((sum, r) => sum + r.total_cents, 0);

  // Show the latest months by default: scroll to the right end when the table first appears
  // and whenever the set of months changes (not on every reload, so the user's position stays).
  const scrollRef = useRef<HTMLDivElement>(null);
  const hasRows = rows.length > 0;
  const monthsKey = months.join(",");
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [hasRows, monthsKey]);

  return (
    <section style={{ marginBottom: 32 }}>
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <p>No {title.toLowerCase()} yet.</p>
      ) : (
        <div ref={scrollRef} style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
            <thead>
              <tr>
                <th style={th("left", true)}>Category</th>
                {months.map((m) => (
                  <th key={m} style={th("right")}>{monthLabel(m)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {names.map((name) => (
                <tr key={name}>
                  <td style={td("left", undefined, true)}>{name}</td>
                  {months.map((m) => {
                    const v = cell.get(`${name}|${m}`);
                    return (
                      <td key={m} style={td("right", v)}>
                        {v !== undefined && (
                          <button style={linkButton} title="Show transactions" onClick={() => onSelect(name, m)}>
                            {fmt(v)}
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ fontWeight: "bold" }}>
                <td style={{ ...td("left", undefined, true), borderTop: "2px solid #333" }}>Total</td>
                {months.map((m) => {
                  const hasData = rows.some((r) => r.month === m);
                  return (
                    <td key={m} style={{ ...td("right", monthTotal(m)), borderTop: "2px solid #333" }}>
                      {hasData && (
                        <button
                          style={linkButton}
                          title="Show all transactions for the month"
                          onClick={() => onSelect(null, m)}
                        >
                          {fmt(monthTotal(m))}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
