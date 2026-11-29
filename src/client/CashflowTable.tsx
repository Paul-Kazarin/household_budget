import type { ReactNode } from "react";
import { cardStyle } from "./cardStyle";
import { MonthColumns, monthTableWidth } from "./MonthColumns";
import { rangeText, type Unit } from "./period";
import {
  NEGATIVE_FUTURE_VALUE,
  NOW_BG,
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
  accountFlow,
  accounts,
  accountId,
  onAccountChange,
  projectedMonths,
  currentMonth,
  unit = "month",
  controls,
}: {
  months: string[];
  /** Balance: all bank accounts. */
  balance: Map<string, number>;
  /** Account flow: the account chosen in the dropdown; null when there are no accounts. */
  accountFlow: Map<string, number> | null;
  accounts: { id: number; name: string }[];
  accountId: number | null;
  onAccountChange: (id: number) => void;
  projectedMonths: Set<string>;
  currentMonth: string;
  unit?: Unit;
  /** "Number of months for forecast" and "Show by", shown in the heading. */
  controls?: ReactNode;
}) {
  const scrollRef = useCenterOnMonth(currentMonth, months.length > 0, months.join(","));
  // Same column layout as Expenses and Income: in the Months view the current month is double width here.
  const splitMonth = unit === "month" ? currentMonth : null;

  return (
    <section aria-label="Cashflow" style={cardStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>Cashflow</h2>
        {controls}
      </div>
      {months.length === 0 ? (
        <p>No data yet.</p>
      ) : (
        <div ref={scrollRef} style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "separate", borderSpacing: 0, tableLayout: "fixed", width: monthTableWidth(months, splitMonth) }}>
            <MonthColumns months={months} splitMonth={splitMonth} merged />
            <thead>
              <tr>
                <th style={th("left", true)}>{unit === "month" ? "Month" : unit === "week" ? "Week" : "Day"}</th>
                {months.map((m) => (
                  <th key={m} data-month={m} title={rangeText(m, unit)} style={{ ...th("right", false, projectedMonths.has(m)), ...(m === currentMonth ? { background: NOW_BG } : {}) }}>
                    {monthLabel(m, unit)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { label: "Balance", values: balance },
                ...(accountFlow ? [{ label: "Account flow", values: accountFlow }] : []),
              ].map(({ label, values }) => (
              <tr key={label} style={{ fontWeight: "bold" }}>
                <td style={td("left", undefined, true)}>
                  {label === "Account flow" ? (
                    <>
                      <div>Account flow</div>
                      <select
                        aria-label="Account flow"
                        value={accountId ?? ""}
                        onChange={(e) => onAccountChange(Number(e.target.value))}
                        style={{ maxWidth: 140, fontWeight: "normal" }}
                      >
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : (
                    label
                  )}
                </td>
                {months.map((m) => {
                  const v = values.get(m) ?? 0;
                  const future = projectedMonths.has(m);
                  return (
                    <td
                      key={m}
                      style={{
                        ...td("right", v, false, future),
                        ...(future && v < 0 ? { color: NEGATIVE_FUTURE_VALUE } : {}),
                        ...(m === currentMonth ? { background: NOW_BG } : {}),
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
        from the start. Pink means the forecast is below zero. Account flow is the same calculation for the account you choose in its dropdown (its initial balance, its transactions and the payments and income assigned to it; adjusted forecasts are not applied to it). Your last choice is remembered.
      </p>
    </section>
  );
}
