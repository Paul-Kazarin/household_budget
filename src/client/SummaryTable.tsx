import type { CSSProperties } from "react";
import { UNCATEGORIZED } from "./forecast";
import { cardStyle } from "./cardStyle";
import { PROJECTED_LABEL, fmt, monthLabel, td, th, useCenterOnMonth } from "./tableStyles";

export { monthLabel };

export type SummaryRow = {
  category: string;
  month: string;
  kind: "expense" | "income";
  total_cents: number;
};

const linkButton: CSSProperties = {
  background: "none",
  border: "none",
  padding: 0,
  font: "inherit",
  color: "inherit",
  cursor: "pointer",
  textDecoration: "underline dotted",
};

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

  const hasRows = rows.length > 0;
  const scrollRef = useCenterOnMonth(currentMonth, hasRows, months.join(","));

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
