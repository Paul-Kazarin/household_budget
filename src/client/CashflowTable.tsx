import { cardStyle } from "./cardStyle";
import { rangeText, type Unit } from "./period";
import {
  NEGATIVE_FUTURE_VALUE,
  PROJECTED_LABEL,
  fmt,
  monthLabel,
  td,
  th,
  useCenterOnMonth,
} from "./tableStyles";

export function CashflowTable({
  months,
  balance,
  cash,
  projectedMonths,
  currentMonth,
  unit = "month",
}: {
  months: string[];
  /** Balance: all bank accounts. */
  balance: Map<string, number>;
  /** Cash: the Chase account only; null when there is no such account. */
  cash: Map<string, number> | null;
  projectedMonths: Set<string>;
  currentMonth: string;
  unit?: Unit;
}) {
  const scrollRef = useCenterOnMonth(currentMonth, months.length > 0, months.join(","));

  return (
    <section aria-label="Cashflow" style={cardStyle}>
      <h2 style={{ marginTop: 0 }}>Cashflow</h2>
      {months.length === 0 ? (
        <p>No data yet.</p>
      ) : (
        <div ref={scrollRef} style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
            <thead>
              <tr>
                <th style={th("left", true)}>{unit === "month" ? "Month" : unit === "week" ? "Week" : "Day"}</th>
                {months.map((m) => (
                  <th key={m} data-month={m} title={rangeText(m, unit)} style={th("right", false, projectedMonths.has(m))}>
                    {monthLabel(m, unit)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { label: "Balance", values: balance },
                ...(cash ? [{ label: "Cash", values: cash }] : []),
              ].map(({ label, values }) => (
              <tr key={label} style={{ fontWeight: "bold" }}>
                <td style={td("left", undefined, true)}>{label}</td>
                {months.map((m) => {
                  const v = values.get(m) ?? 0;
                  const future = projectedMonths.has(m);
                  return (
                    <td
                      key={m}
                      style={{
                        ...td("right", v, false, future),
                        ...(future && v < 0 ? { color: NEGATIVE_FUTURE_VALUE } : {}),
                      }}
                    >
                      {fmt(v)}
                    </td>
                  );
                })}
              </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p style={{ fontSize: 13, margin: "6px 0 0", color: PROJECTED_LABEL }}>
        {unit !== "month" && (
          <>
            By {unit}: the balance at the end of each {unit}. It is worked out day by day from the initial balances at the start
            of the current month, using real transactions up to today and the forecast items dated after today. The month
            view nets the current month's forecast by category instead, so the two can differ for this month.{" "}
          </>
        )}
        Balance starts from the total of the accounts' initial balances (the cash at the start of the current
        month) and adds this month's Income and Expenses "Real + forecasted" (so it updates as you add transactions or adjust forecasts). Each blue month then adds its income and subtracts
        its expenses (forecast plus real transactions dated in it). Earlier months are worked out backwards
        from the start. Pink means the forecast is below zero. Cash is the same calculation for the Chase account only (its initial balance, its transactions and the payments and income assigned to it; adjusted forecasts are not applied to it).
      </p>
    </section>
  );
}
