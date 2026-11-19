import { useEffect, useRef, type CSSProperties } from "react";
import { UNCATEGORIZED } from "./forecast";
import { cardStyle } from "./cardStyle";

export type SummaryRow = {
  category: string;
  month: string;
  kind: "expense" | "income";
  total_cents: number;
};

export const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const fmt = (cents: number) => (cents / 100).toFixed(2);

// Projected (future) months use blue: dark blue for the month label, blue for the values.
const PROJECTED_LABEL = "#0b2a6f";
const PROJECTED_VALUE = "#1d6fe0";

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
const th = (align: "left" | "right", first = false, projected = false): CSSProperties => ({
  textAlign: align,
  padding: "6px 10px",
  borderBottom: "1px solid #999",
  whiteSpace: "nowrap",
  minWidth: first ? undefined : 90,
  color: projected ? PROJECTED_LABEL : undefined,
  ...(first ? frozen : {}),
});
const td = (align: "left" | "right", value?: number, first = false, projected = false): CSSProperties => ({
  textAlign: align,
  padding: "4px 10px",
  borderBottom: "1px solid #eee",
  whiteSpace: "nowrap",
  color: projected ? PROJECTED_VALUE : value !== undefined && value < 0 ? "#b00020" : undefined,
  ...(first ? frozen : {}),
});

export function SummaryTable({
  title,
  rows,
  months,
  projectedMonths,
  currentMonth,
  projectionSource,
  onSelect,
}: {
  title: string;
  rows: SummaryRow[];
  months: string[];
  projectedMonths: Set<string>;
  currentMonth: string;
  projectionSource: string;
  onSelect: (category: string | null, month: string) => void;
}) {
  const names = [...new Set(rows.map((r) => r.category))].sort((a, b) =>
    a === UNCATEGORIZED ? 1 : b === UNCATEGORIZED ? -1 : a.localeCompare(b)
  );
  const cell = new Map(rows.map((r) => [`${r.category}|${r.month}`, r.total_cents]));
  const monthTotal = (m: string) =>
    rows.filter((r) => r.month === m).reduce((sum, r) => sum + r.total_cents, 0);

  // Show the current month by default, centered in the space right of the frozen Category column,
  // so a few past and future months are visible around it. Scroll when the table first appears and
  // whenever the set of months changes, not on every reload, so the user's position stays.
  const scrollRef = useRef<HTMLDivElement>(null);
  const hasRows = rows.length > 0;
  const monthsKey = months.join(",");
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const th = el.querySelector<HTMLElement>(`th[data-month="${currentMonth}"]`);
    if (!th) {
      el.scrollLeft = el.scrollWidth;
      return;
    }
    const frozenWidth = el.querySelector<HTMLElement>("th")?.offsetWidth ?? 0;
    const monthCenter = th.offsetLeft + th.offsetWidth / 2;
    el.scrollLeft = Math.max(0, monthCenter - (frozenWidth + (el.clientWidth - frozenWidth) / 2));
  }, [hasRows, monthsKey, currentMonth]);

  return (
    <section aria-label={title} style={cardStyle}>
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      {rows.length === 0 ? (
        <p>No {title.toLowerCase()} yet.</p>
      ) : (
        <div ref={scrollRef} style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
            <thead>
              <tr>
                <th style={th("left", true)}>Category</th>
                {months.map((m) => (
                  <th key={m} data-month={m} style={th("right", false, projectedMonths.has(m))}>
                    {monthLabel(m)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {names.map((name) => (
                <tr key={name}>
                  <td style={td("left", undefined, true)}>{name}</td>
                  {months.map((m) => {
                    const v = cell.get(`${name}|${m}`);
                    const projected = projectedMonths.has(m);
                    return (
                      <td key={m} style={td("right", v, false, projected)}>
                        {v !== undefined && (
                          <button
                            style={linkButton}
                            title={projected ? "Show forecast details" : "Show transactions"}
                            onClick={() => onSelect(name, m)}
                          >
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
                  const projected = projectedMonths.has(m);
                  return (
                    <td
                      key={m}
                      style={{ ...td("right", monthTotal(m), false, projected), borderTop: "2px solid #333" }}
                    >
                      {hasData && (
                        <button
                          style={linkButton}
                          title={projected ? "Show all forecast items for the month" : "Show all transactions for the month"}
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
      {rows.length > 0 && projectedMonths.size > 0 && (
        <p style={{ fontSize: 13, margin: "6px 0 0", color: PROJECTED_LABEL }}>
          Blue months are in the future: a forecast from {projectionSource}, plus any transactions you
          have already dated there. Click a cell for the details.
        </p>
      )}
    </section>
  );
}
