import { cardStyle } from "./cardStyle";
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
  cash,
  projectedMonths,
  currentMonth,
}: {
  months: string[];
  cash: Map<string, number>;
  projectedMonths: Set<string>;
  currentMonth: string;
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
                <th style={th("left", true)}>Month</th>
                {months.map((m) => (
                  <th key={m} data-month={m} style={th("right", false, projectedMonths.has(m))}>
                    {monthLabel(m)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr style={{ fontWeight: "bold" }}>
                <td style={td("left", undefined, true)}>Cash</td>
                {months.map((m) => {
                  const v = cash.get(m) ?? 0;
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
            </tbody>
          </table>
        </div>
      )}
      <p style={{ fontSize: 13, margin: "6px 0 0", color: PROJECTED_LABEL }}>
        Cash starts from the total of the accounts' initial balances (the cash at the start of the current
        month) and adds this month's Income and Expenses "Real + forecasted" (so it updates as you add transactions or adjust forecasts). Each blue month then adds its income and subtracts
        its expenses (forecast plus real transactions dated in it). Earlier months are worked out backwards
        from the start. Pink means the forecast cash is below zero.
      </p>
    </section>
  );
}
