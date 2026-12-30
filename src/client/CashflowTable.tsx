import type { ReactNode } from "react";
import { cardStyle } from "./cardStyle";
import { MonthColumns, monthTableWidth } from "./MonthColumns";
import { rangeText, type Unit } from "./period";
import { SectionTitle, useSection } from "./sections";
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
import { t } from "./i18n";

/** The Account flow dropdown's value for "Cash accounts": the total of all accounts that are not Savings. */
export const CASH_ACCOUNTS = "cash" as const;
export function CashflowTable({
  embedded = false,
  months,
  balance,
  accountFlow,
  saldo,
  accounts,
  cashOption = false,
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
  /** Saldo: the period's total income minus its total expenses (expenses are negative, so it is their sum). */
  saldo: Map<string, number>;
  accounts: { id: number; name: string }[];
  /** Whether to offer "Cash accounts" (the total of every account that is not Savings) in the dropdown. */
  cashOption?: boolean;
  accountId: number | typeof CASH_ACCOUNTS | null;
  onAccountChange: (id: number | typeof CASH_ACCOUNTS) => void;
  projectedMonths: Set<string>;
  currentMonth: string;
  unit?: Unit;
  /** "Number of periods for forecast" and "Show by", shown in the heading. */
  controls?: ReactNode;
  /** Inside the combined Expenses, Income and Cashflow section: no card and no own open/close, just a heading. */
  embedded?: boolean;
}) {
  const scrollRef = useCenterOnMonth(currentMonth, months.length > 0, months.join(","));
  // Same column layout as Expenses and Income: in the Months view the current month is double width here.
  const splitMonth = unit === "month" ? currentMonth : null;
  const own = useSection("Cashflow");
  const { id, toggle } = own;
  const open = embedded ? true : own.open;
  return (
    <section aria-label={t("Cashflow")} style={embedded ? undefined : cardStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: open ? 8 : 0 }}>
        {embedded ? <h3 style={{ margin: 0, fontSize: 22 }}>{t("Cashflow")}</h3> : <SectionTitle id={id} open={open} onToggle={toggle} style={{ margin: 0 }}>{t("Cashflow")}</SectionTitle>}
        {open && controls}
      </div>
      {!open ? null : months.length === 0 ? (
        <p>{t("No data yet.")}</p>
      ) : (
        <div ref={scrollRef} style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "separate", borderSpacing: 0, tableLayout: "fixed", width: monthTableWidth(months, splitMonth) }}>
            <MonthColumns months={months} splitMonth={splitMonth} merged />
            <thead>
              <tr>
                <th style={th("left", true)}>{unit === "month" ? t("Month") : unit === "week" ? t("Week") : t("Day")}</th>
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
                { label: "Saldo", values: saldo },
              ].map(({ label, values }) => (
              <tr key={label} style={{ fontWeight: "bold" }}>
                <td style={td("left", undefined, true)}>
                  {label === "Account flow" ? (
                    <>
                      <div>{t("Account flow")}</div>
                      <select
                        aria-label={t("Account flow")}
                        value={accountId ?? ""}
                        onChange={(e) => onAccountChange(e.target.value === CASH_ACCOUNTS ? CASH_ACCOUNTS : Number(e.target.value))}
                        style={{ maxWidth: 140, fontWeight: "normal" }}
                      >
                        {cashOption && <option value={CASH_ACCOUNTS}>{t("Cash accounts")}</option>}
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : label === "Saldo" ? (
                    <span title={t("Total income minus total expenses of the period (the two Total rows of the Income and Expenses tables; the current period is Fact + Plan). Transfers are not included.")}>{t("Saldo")}</span>
                  ) : (
                    t(label)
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
      {open && (
      <p style={{ fontSize: 13, margin: "6px 0 0", color: PROJECTED_LABEL }}>
        {unit !== "month" && (
          <>
            {t("By {unit}: the balance at the end of each {unit}. It is worked out day by day from the balances at the end of last month, using real transactions up to today and the forecast items dated after today. The month view nets the current month's forecast by category instead, so the two can differ for this month.", { unit: t(unit) })}{" "}
          </>
        )}
        {t("Balance starts from the total of the accounts' balances at the end of last month (the cash at the start of the current month) and adds this month's Income and Expenses \"Fact + Plan\" (so it updates as you add transactions or adjust forecasts). Each blue month then adds its income and subtracts its expenses (forecast plus real transactions dated in it). Earlier months are worked out backwards from the start. Pink means the forecast is below zero. Account flow is the same calculation for the account you choose in its dropdown, or for \"Cash accounts\", the total of every account that is not Savings (its initial balance, its transactions and the payments and income assigned to it; adjusted forecasts are not applied to it). Your last choice is remembered. Saldo is the total income minus the total expenses of each period (so it is negative when you spend more than you earn): it is what Income and Expenses add up to, not the cash in the bank.")}
      </p>
      )}
    </section>
  );
}
