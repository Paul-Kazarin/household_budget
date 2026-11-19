import type { CSSProperties } from "react";
import { UNCATEGORIZED, forecastedValue } from "./forecast";
import { cardStyle } from "./cardStyle";
import {
  NEGATIVE_FUTURE_VALUE,
  PROJECTED_LABEL,
  PROJECTED_VALUE,
  fmt,
  monthLabel,
  nowCell,
  NOW_BG,
  NOW_BORDER,
  td,
  th,
  useCenterOnMonth,
} from "./tableStyles";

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

const subHeader = (forecasted: boolean): CSSProperties => ({
  ...th("right"),
  fontSize: 12,
  fontWeight: "normal",
  color: forecasted ? PROJECTED_LABEL : undefined,
});

export function SummaryTable({
  title,
  kind,
  rows,
  months,
  projectedMonths,
  currentMonth,
  currentForecast,
  projectionSource,
  onSelect,
}: {
  title: string;
  /** Expenses show their forecasted values as negative amounts, income as positive ones. */
  kind: "expense" | "income";
  rows: SummaryRow[];
  months: string[];
  projectedMonths: Set<string>;
  currentMonth: string;
  /** Forecast for the whole current month by category (signed sums, expenses negative). */
  currentForecast: Map<string, number>;
  projectionSource: string;
  onSelect: (category: string | null, month: string) => void;
}) {
  const names = [...new Set([...rows.map((r) => r.category), ...currentForecast.keys()])].sort((a, b) =>
    a === UNCATEGORIZED ? 1 : b === UNCATEGORIZED ? -1 : a.localeCompare(b)
  );
  const cell = new Map(rows.map((r) => [`${r.category}|${r.month}`, r.total_cents]));
  const monthTotal = (m: string) =>
    rows.filter((r) => r.month === m).reduce((sum, r) => sum + r.total_cents, 0);
  const forecastTotal = [...currentForecast.values()].reduce((sum, v) => sum + v, 0);

  const hasRows = rows.length > 0 || currentForecast.size > 0;
  const scrollRef = useCenterOnMonth(currentMonth, hasRows, months.join(","));

  // "Forecasted" half of the current month: forecast minus real. Expenses are shown negative like the
  // other expense amounts. Blue, or pink when real is already greater than the forecast.
  const forecastedCell = (forecast: number, real: number, bold = false) => {
    if (forecast === 0 && real === 0) return null;
    const { cents, over } = forecastedValue(forecast, real, kind);
    return (
      <span
        title={`Forecast ${fmt(Math.abs(forecast))} minus real ${fmt(Math.abs(real))}`}
        style={{ color: over ? NEGATIVE_FUTURE_VALUE : PROJECTED_VALUE, fontWeight: bold ? "bold" : undefined }}
      >
        {fmt(cents)}
      </span>
    );
  };

  return (
    <section aria-label={title} style={cardStyle}>
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      {!hasRows ? (
        <p>No {title.toLowerCase()} yet.</p>
      ) : (
        <div ref={scrollRef} style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
            <thead>
              <tr>
                <th rowSpan={2} style={th("left", true)}>Category</th>
                {months.map((m) =>
                  m === currentMonth ? (
                    <th
                      key={m}
                      data-month={m}
                      colSpan={2}
                      style={{
                        ...th("right", false, false),
                        borderBottom: "none",
                        textAlign: "center",
                        background: NOW_BG,
                        borderTop: NOW_BORDER,
                        borderLeft: NOW_BORDER,
                        borderRight: NOW_BORDER,
                        borderTopLeftRadius: 6,
                        borderTopRightRadius: 6,
                      }}
                    >
                      {monthLabel(m)}
                    </th>
                  ) : (
                    <th key={m} data-month={m} rowSpan={2} style={th("right", false, projectedMonths.has(m))}>
                      {monthLabel(m)}
                    </th>
                  )
                )}
              </tr>
              <tr>
                <th style={{ ...subHeader(false), ...nowCell("left") }}>real</th>
                <th style={{ ...subHeader(true), ...nowCell("right") }}>forecasted</th>
              </tr>
            </thead>
            <tbody>
              {names.map((name) => (
                <tr key={name}>
                  <td style={td("left", undefined, true)}>{name}</td>
                  {months.map((m) => {
                    const v = cell.get(`${name}|${m}`);
                    const projected = projectedMonths.has(m);
                    const real = (
                      <td
                        key={m}
                        style={{
                          ...td("right", v, false, projected),
                          ...(m === currentMonth ? nowCell("left") : {}),
                        }}
                      >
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
                    if (m !== currentMonth) return real;
                    return [
                      real,
                      <td
                        key={`${m}-forecasted`}
                        data-part="forecasted"
                        style={{ ...td("right"), ...nowCell("right") }}
                      >
                        {forecastedCell(currentForecast.get(name) ?? 0, v ?? 0)}
                      </td>,
                    ];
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
                  const real = (
                    <td
                      key={m}
                      style={{
                        ...td("right", monthTotal(m), false, projected),
                        borderTop: "2px solid #333",
                        ...(m === currentMonth ? nowCell("left", "bottom") : {}),
                      }}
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
                  if (m !== currentMonth) return real;
                  return [
                    real,
                    <td
                      key={`${m}-forecasted`}
                      data-part="forecasted"
                      style={{ ...td("right"), borderTop: "2px solid #333", ...nowCell("right", "bottom") }}
                    >
                      {forecastedCell(forecastTotal, monthTotal(m), true)}
                    </td>,
                  ];
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {hasRows && projectedMonths.size > 0 && (
        <p style={{ fontSize: 13, margin: "6px 0 0", color: PROJECTED_LABEL }}>
          Blue months are in the future: a forecast from {projectionSource}, plus any transactions you
          have already dated there. Click a cell for the details.
        </p>
      )}
      {hasRows && currentForecast.size > 0 && (
        <p style={{ fontSize: 13, margin: "6px 0 0", color: PROJECTED_LABEL }}>
          The current month is split: <strong>real</strong> is what was added or imported,{" "}
          <strong>forecasted</strong> is the month's forecast minus real{kind === "expense" ? " (shown negative, like the other expense amounts)" : ""}.{" "}
          <span style={{ color: NEGATIVE_FUTURE_VALUE }}>Pink</span> means real is already greater than the
          forecast.
        </p>
      )}
    </section>
  );
}
