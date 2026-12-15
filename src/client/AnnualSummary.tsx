import { useEffect, useMemo, useState } from "react";
import { cardStyle } from "./cardStyle";
import { SectionTitle, useSection } from "./sections";
import { buildAnnual } from "./annual";
import { generateForecast, monthKey, type ForecastRow } from "./forecast";
import { fmt, NOW_BG, th, td } from "./tableStyles";

type Props = {
  payments: Parameters<typeof generateForecast>[0]["payments"];
  sources: Parameters<typeof generateForecast>[0]["sources"];
  /** Changes whenever the page's data is reloaded, so the real totals are fetched again. */
  version: unknown;
  /** The current month's Fact + Plan for one table, from the real monthly rows. */
  currentExpected: (kind: "expense" | "income", monthlyRows: ForecastRow[]) => number;
};

const YEARS_AHEAD = 6;
const LABELS = [
  "Total year Income",
  "Total year expenses",
  "Total year saldo",
  "Average monthly income of the year",
  "Average monthly expenses of the year",
  "Average monthly saldo of the year",
];

export function AnnualSummary({ payments, sources, version, currentExpected }: Props) {
  const { id, open, toggle } = useSection("Annual summary");
  const [rows, setRows] = useState<ForecastRow[] | null>(null);
  const [error, setError] = useState("");
  // Real totals per month, whatever the page's Show by unit is. Only loaded while the section is open.
  useEffect(() => {
    if (!open) return;
    let live = true;
    fetch("/api/summary").then(async (res) => {
      if (!live) return;
      if (!res.ok) return setError("Could not load the annual summary.");
      setError("");
      setRows(await res.json());
    });
    return () => {
      live = false;
    };
  }, [open, version]);

  const years = useMemo(() => {
    if (!open || !rows) return [];
    const today = new Date();
    const lastYear = today.getFullYear() + YEARS_AHEAD;
    const count = (lastYear - today.getFullYear()) * 12 + 12 - today.getMonth() - 1;
    const forecast = generateForecast({ payments, sources, today, count });
    return buildAnnual({
      realRows: rows,
      forecastItems: forecast.items,
      currentMonth: monthKey(today),
      current: { income: currentExpected("income", rows), expense: currentExpected("expense", rows) },
      lastYear,
    });
  }, [open, rows, payments, sources, currentExpected]);

  const avg = (cents: number, months: number) => Math.round(cents / months);
  const cells = (y: (typeof years)[number]) => [
    y.income,
    y.expense,
    y.income + y.expense,
    avg(y.income, y.months),
    avg(y.expense, y.months),
    avg(y.income + y.expense, y.months),
  ];
  return (
    <section aria-label="Annual summary" style={cardStyle}>
      <SectionTitle id={id} open={open} onToggle={toggle} style={{ marginTop: 0 }}>Annual summary</SectionTitle>
      {open && (
        <>
          {error && <p style={{ color: "var(--err)" }}>{error}</p>}
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={{ ...th("left", true), minWidth: 190, width: 190, maxWidth: 190 }} />
                  {years.map((y) => (
                    <th key={y.year} style={{ ...th("right", false, y.projected), ...(y.current ? { background: NOW_BG } : {}) }}>
                      {y.year}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {LABELS.map((label, row) => (
                  <tr key={label}>
                    <td style={{ ...td("left", undefined, true), minWidth: 190, width: 190, maxWidth: 190 }} title={label}>
                      {label}
                    </td>
                    {years.map((y) => {
                      const value = cells(y)[row];
                      return (
                        <td
                          key={y.year}
                          title={row >= 3 ? `Over ${y.months} month${y.months === 1 ? "" : "s"}` : undefined}
                          style={{ ...td("right", value, false, y.projected), ...(y.current ? { background: NOW_BG } : {}) }}
                        >
                          {fmt(value)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
