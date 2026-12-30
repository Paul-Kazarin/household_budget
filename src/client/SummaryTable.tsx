import { useState, type CSSProperties, type ReactNode } from "react";
import type { ForecastItem } from "./forecast";
import { UNCATEGORIZED, forecastFromRemaining, forecastedTotal, forecastedValue, monthExpectedTotal, spentOf } from "./forecast";
import { toCents } from "./money";
import { cardStyle } from "./cardStyle";
import { MonthColumns, monthTableWidth } from "./MonthColumns";
import { CategoryPieDialog, type PieAmount } from "./CategoryPieDialog";
import { headerButtonStyle } from "./buttonStyle";
import { MAX_PERIODS, rangeText, type Unit } from "./period";
import { SectionTitle, useSection } from "./sections";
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
import { t } from "./i18n";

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
  embedded = false,
  title,
  kind,
  rows,
  months,
  projectedMonths,
  currentMonth,
  unit = "month",
  currentForecast,
  expectedExceedsIncome = false,
  calculatedForecast,
  onEditForecast,
  projectionSource,
  onSelect,
  controls,
  currentItems = [],
  forecastItems = [],
  onCategory,
  hasDetails,
  onTotals,
}: {
  title: string;
  /** Expenses show their forecasted values as negative amounts, income as positive ones. */
  kind: "expense" | "income";
  rows: SummaryRow[];
  months: string[];
  projectedMonths: Set<string>;
  /** The current period's key (the month, the day or the week's Monday). */
  currentMonth: string;
  /** Column unit. The current-month split (real / forecasted, adjustments, Fact + Plan) exists only for months. */
  unit?: Unit;
  /** Forecast for the whole current month by category (signed sums, expenses negative). */
  currentForecast: Map<string, number>;
  /** The calculated forecast items of the current month for this table (they have the subcategories). */
  currentItems?: ForecastItem[];
  /** The forecast items of all the future months for this table, for the subcategory pie of a future month. */
  forecastItems?: ForecastItem[];
  expectedExceedsIncome?: boolean;
  /** The same, as calculated from Monthly payments or Income, before the user's own adjustments. */
  calculatedForecast: Map<string, number>;
  /** Saves the user's own forecast (positive cents) for a category this month; null goes back to the calculated one. */
  onEditForecast: (category: string, forecastCents: number | null) => Promise<void> | void;
  projectionSource: string;
  onSelect: (category: string | null, month: string) => void;
  /** Opens the category's Details chart; `hasDetails` says whether the name is a real category ("Uncategorized" is not). */
  onCategory?: (category: string) => void;
  /** Opens the chart of the Expenses and Income totals per period (the "Total" label is the link). */
  onTotals?: () => void;
  hasDetails?: (category: string) => boolean;
  /** "Number of periods for forecast" and "Show by", shown in the heading. */
  controls?: ReactNode;
  /** Inside the combined Expenses, Income and Cashflow section: no card and no own open/close, just a heading. */
  embedded?: boolean;
}) {
  const names = [...new Set([...rows.map((r) => r.category), ...currentForecast.keys()])].sort((a, b) =>
    a === UNCATEGORIZED ? 1 : b === UNCATEGORIZED ? -1 : a.localeCompare(b)
  );
  const cell = new Map(rows.map((r) => [`${r.category}|${r.month}`, r.total_cents]));
  const monthTotal = (m: string) =>
    rows.filter((r) => r.month === m).reduce((sum, r) => sum + r.total_cents, 0);
  const currentReals = new Map(
    rows.filter((r) => r.month === currentMonth).map((r) => [r.category, r.total_cents] as const)
  );
  const forecastedSum = forecastedTotal(currentForecast, currentReals, kind);

  const splitKey = unit === "month" ? currentMonth : null; // the column pair with real / forecasted
  // Days and weeks have no split block: the current day or week only gets a grey background.
  const nowBg = (m: string): CSSProperties => (unit !== "month" && m === currentMonth ? { background: NOW_BG } : {});
  const noun = unit === "month" ? "month" : unit;
  const hasRows = rows.length > 0 || currentForecast.size > 0;
  const own = useSection(title);
  const { id: sectionKey, toggle } = own;
  const open = embedded ? true : own.open;
  const [pieMonth, setPieMonth] = useState<string | null>(null); // the month whose pie is open
  // The pie chart: per category, what is real so far, and what is expected for the whole month (Fact + Plan: the
  // larger of real and forecast, which adds up to the Fact + Plan row; a category over its forecast counts once).
  const pieFact: PieAmount[] = [];
  const piePlan: PieAmount[] = [];
  for (const name of names) {
    const real = cell.get(`${name}|${currentMonth}`) ?? 0;
    const forecast = currentForecast.get(name) ?? 0;
    const sign = kind === "expense" ? -1 : 1;
    pieFact.push({ label: name, cents: real });
    piePlan.push({ label: name, cents: sign * Math.max(spentOf(real, kind), Math.abs(forecast)) });
  }

  // Any other month: one set of amounts, exactly what its column shows (real; plus the forecast in a future month).
  const monthAmounts = (m: string): PieAmount[] => names.map((name) => ({ label: name, cents: cell.get(`${name}|${m}`) ?? 0 }));
  // Adjusting the current month's forecast: click a "forecasted" cell, type what is still expected.
  const [editing, setEditing] = useState<{ category: string; text: string } | null>(null);
  const [editError, setEditError] = useState("");
  const realOf = (name: string) => cell.get(`${name}|${currentMonth}`) ?? 0;
  const isAdjusted = (name: string) => (currentForecast.get(name) ?? 0) !== (calculatedForecast.get(name) ?? 0);

  const startEdit = (name: string) => {
    const { cents } = forecastedValue(currentForecast.get(name) ?? 0, realOf(name), kind);
    setEditing({ category: name, text: fmt(cents) });
    setEditError("");
  };
  const stopEdit = () => {
    setEditing(null);
    setEditError("");
  };
  const commitEdit = async () => {
    if (!editing) return;
    const name = editing.category;
    if (editing.text.trim() === "") {
      // An empty box goes back to the calculated forecast.
      if (isAdjusted(name)) await onEditForecast(name, null);
      return stopEdit();
    }
    const typed = toCents(editing.text);
    if (typed === null) return setEditError(t("Enter a valid amount."));
    const forecast = forecastFromRemaining(typed, realOf(name), kind);
    if (forecast === null) return setEditError(t("That is below zero: fact is already greater than that."));
    if (forecast === Math.abs(calculatedForecast.get(name) ?? 0)) {
      if (isAdjusted(name)) await onEditForecast(name, null); // same as calculated: nothing to keep
    } else if (forecast !== Math.abs(currentForecast.get(name) ?? 0)) {
      await onEditForecast(name, forecast);
    }
    stopEdit();
  };
  const scrollRef = useCenterOnMonth(currentMonth, hasRows, months.join(","));

  // "Forecasted" half of the current month: forecast minus real. Expenses are shown negative like the
  // other expense amounts. Blue, or pink when real is already greater than the forecast.
  const forecastedCell = (forecast: number, real: number, bold = false, adjustedFrom?: number) => {
    if (forecast === 0 && real === 0 && adjustedFrom === undefined) return null;
    const { cents, over } = forecastedValue(forecast, real, kind);
    const base = t("Forecast {a} minus fact {b}", { a: fmt(Math.abs(forecast)), b: fmt(spentOf(real, kind)) });
    const title =
      adjustedFrom !== undefined
        ? `${base}. ${t("You adjusted it (calculated forecast {a}). Click to change, empty to reset.", { a: fmt(Math.abs(adjustedFrom)) })}`
        : bold
          ? base
          : `${base}. ${t("Click to adjust.")}`;
    return (
      <span
        title={title}
        style={{ color: over ? NEGATIVE_FUTURE_VALUE : PROJECTED_VALUE, fontWeight: bold ? "bold" : undefined }}
      >
        {fmt(cents)}
        {adjustedFrom !== undefined && "*"}
      </span>
    );
  };

  return (
    <section aria-label={t(title)} style={embedded ? undefined : cardStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: open ? 8 : 0 }}>
        {embedded ? <h3 style={{ margin: 0, fontSize: 22 }}>{t(title)}</h3> : <SectionTitle id={sectionKey} open={open} onToggle={toggle} style={{ margin: 0 }}>{t(title)}</SectionTitle>}
        {open && controls}
      </div>
      {!open ? null : !hasRows ? (
        <p>{t("No {what} yet.", { what: t(title).toLowerCase() })}</p>
      ) : (
        <div ref={scrollRef} style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "separate", borderSpacing: 0, tableLayout: "fixed", width: monthTableWidth(months, splitKey) }}>
            <MonthColumns months={months} splitMonth={splitKey} />
            <thead>
              <tr>
                <th rowSpan={splitKey ? 2 : 1} style={th("left", true)}>{t("Category")}</th>
                {months.map((m) =>
                  m === splitKey ? (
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
                      {/* Opens a pie chart of this month by category. */}
                      <div style={{ marginBottom: 4 }}>
                        <button
                          type="button"
                          data-pie-button
                          title={t("Pie chart of {what} by category this month", { what: t(title).toLowerCase() })}
                          style={{ ...headerButtonStyle, padding: "0 7px", fontSize: 12, fontWeight: "normal" }}
                          onClick={() => setPieMonth(m)}
                        >
                          {t("Chart")}
                        </button>
                      </div>
                      {monthLabel(m, unit)}
                    </th>
                  ) : (
                    <th key={m} data-month={m} rowSpan={splitKey ? 2 : 1} title={rangeText(m, unit)} style={{ ...th("right", false, projectedMonths.has(m)), ...nowBg(m) }}>
                      {unit === "month" && (
                        <div style={{ marginBottom: 4 }}>
                          <button
                            type="button"
                            data-pie-button
                            title={t("Pie chart of {what} by category in {month}", { what: t(title).toLowerCase(), month: monthLabel(m, unit) })}
                            style={{ ...headerButtonStyle, padding: "0 7px", fontSize: 12, fontWeight: "normal" }}
                            onClick={() => setPieMonth(m)}
                          >
                            {t("Chart")}
                          </button>
                        </div>
                      )}
                      {monthLabel(m, unit)}
                    </th>
                  )
                )}
              </tr>
              {splitKey && (
                <tr>
                  <th style={{ ...subHeader(false), ...nowCell("left") }}>{t("fact")}</th>
                  <th style={{ ...subHeader(true), ...nowCell("right") }}>{t("plan")}</th>
                </tr>
              )}
            </thead>
            <tbody>
              {names.map((name) => (
                <tr key={name}>
                  <td style={td("left", undefined, true)} title={onCategory && hasDetails?.(name) ? t("Details of {name}", { name }) : name}>
                    {onCategory && hasDetails?.(name) ? (
                      // Opens the same "Details" chart as Categories > Details.
                      <button type="button" data-category-details={name} style={{ ...linkButton, display: "block", width: "100%", textAlign: "left", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} onClick={() => onCategory(name)}>
                        {name}
                      </button>
                    ) : (
                      name
                    )}
                  </td>
                  {months.map((m) => {
                    const v = cell.get(`${name}|${m}`);
                    const projected = projectedMonths.has(m);
                    const real = (
                      <td
                        key={m}
                        style={{
                          ...td("right", v, false, projected),
                          ...nowBg(m),
                          ...(m === splitKey ? nowCell("left") : {}),
                        }}
                      >
                        {v !== undefined && (
                          <button
                            style={linkButton}
                            title={projected ? t("Show forecast details") : t("Show transactions")}
                            onClick={() => onSelect(name, m)}
                          >
                            {fmt(v)}
                          </button>
                        )}
                      </td>
                    );
                    if (m !== splitKey) return real;
                    return [
                      real,
                      <td
                        key={`${m}-forecasted`}
                        data-part="forecasted"
                        tabIndex={editing?.category === name ? undefined : 0}
                        style={{ ...td("right"), ...nowCell("right"), cursor: "pointer" }}
                        onClick={() => {
                          if (!editing) startEdit(name);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && e.target === e.currentTarget && !editing) startEdit(name);
                        }}
                      >
                        {editing?.category === name ? (
                          <>
                            <input
                              aria-label={t("Forecasted {name}", { name })}
                              type="number"
                              step="0.01"
                              autoFocus
                              value={editing.text}
                              style={{ width: 90, textAlign: "right" }}
                              onChange={(e) => setEditing({ category: name, text: e.target.value })}
                              onBlur={stopEdit}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  commitEdit();
                                } else if (e.key === "Escape") {
                                  e.preventDefault();
                                  stopEdit();
                                }
                              }}
                            />
                            {editError && <div style={{ color: "var(--err)", fontSize: 11, whiteSpace: "normal", maxWidth: 160 }}>{editError}</div>}
                          </>
                        ) : (
                          forecastedCell(
                            currentForecast.get(name) ?? 0,
                            v ?? 0,
                            false,
                            isAdjusted(name) ? (calculatedForecast.get(name) ?? 0) : undefined
                          )
                        )}
                      </td>,
                    ];
                  })}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ fontWeight: "bold" }}>
                <td style={{ ...td("left", undefined, true), borderTop: "2px solid var(--text2)" }}>
                  {onTotals ? (
                    // Opens the chart of the Expenses and Income totals per period.
                    <button type="button" data-totals-button style={{ ...linkButton, font: "inherit", fontWeight: "bold" }} title={t("Chart of expenses and income totals")} onClick={onTotals}>
                      {t("Total")}
                    </button>
                  ) : (
                    t("Total")
                  )}
                </td>
                {months.map((m) => {
                  const hasData = rows.some((r) => r.month === m);
                  const projected = projectedMonths.has(m);
                  const real = (
                    <td
                      key={m}
                      style={{
                        ...td("right", monthTotal(m), false, projected),
                        borderTop: "2px solid var(--text2)",
                        ...nowBg(m),
                        ...(m === splitKey ? nowCell("left") : {}),
                      }}
                    >
                      {hasData && (
                        <button
                          style={linkButton}
                          title={projected ? t("Show all forecast items") : t("Show all transactions")}
                          onClick={() => onSelect(null, m)}
                        >
                          {fmt(monthTotal(m))}
                        </button>
                      )}
                    </td>
                  );
                  if (m !== splitKey) return real;
                  return [
                    real,
                    <td
                      key={`${m}-forecasted`}
                      data-part="forecasted"
                      style={{ ...td("right"), borderTop: "2px solid var(--text2)", ...nowCell("right") }}
                    >
                      {currentForecast.size === 0 && monthTotal(m) === 0 ? null : (
                        <span
                          title={t("What is still expected, category by category. Categories already over their forecast (pink) add nothing.")}
                          style={{ color: PROJECTED_VALUE, fontWeight: "bold" }}
                        >
                          {fmt(forecastedSum)}
                        </span>
                      )}
                    </td>,
                  ];
                })}
              </tr>
              {/* Under the current month's Total: real total plus forecasted total, in one cell. It closes the grey block. */}
              {splitKey && (
              <tr style={{ fontWeight: "bold" }}>
                <td style={td("left", undefined, true)}>{t("Fact + Plan")}</td>
                {months.map((m) => {
                  if (m !== splitKey) return <td key={m} style={td("right")} />;
                  const sum = monthExpectedTotal(forecastedSum, monthTotal(m));
                  const empty = currentForecast.size === 0 && monthTotal(m) === 0;
                  return (
                    <td
                      key={m}
                      colSpan={2}
                      data-part="expected"
                      title={`${t("Fact {a} plus plan {b}", { a: fmt(sum.real), b: fmt(sum.forecasted) })}${expectedExceedsIncome ? ", " + t("higher than income's Fact + Plan") : ""}`}
                      style={{
                        ...td("right", empty ? undefined : sum.cents),
                        background: NOW_BG,
                        borderLeft: NOW_BORDER,
                        borderRight: NOW_BORDER,
                        borderBottom: NOW_BORDER,
                        borderBottomLeftRadius: 6,
                        borderBottomRightRadius: 6,
                        ...(expectedExceedsIncome ? { border: "3px solid red" } : {}),
                      }}
                    >
                      {empty ? "" : fmt(sum.cents)}
                    </td>
                  );
                })}
              </tr>
              )}
            </tfoot>
          </table>
        </div>
      )}
      {open && hasRows && unit !== "month" && (
        <p style={{ fontSize: 13, margin: "6px 0 0", color: PROJECTED_LABEL }}>
          {t("By {unit}: the forecast covers the \"Number of periods for forecast\" {unit}s from today (up to {max}). Adjusting the current month's forecast is available by months.", { unit: t(unit === "week" ? "week" : "day"), max: MAX_PERIODS[unit] })}
        </p>
      )}
      {open && hasRows && projectedMonths.size > 0 && (
        <p style={{ fontSize: 13, margin: "6px 0 0", color: PROJECTED_LABEL }}>
          {t("Blue {periods} are in the future: a forecast from {source}, plus any transactions you have already dated there. Click a cell for the details.", { periods: noun === "month" ? t("months") : noun === "week" ? t("weeks") : t("days"), source: projectionSource })}
        </p>
      )}
      {open && hasRows && currentForecast.size > 0 && (
        <p style={{ fontSize: 13, margin: "6px 0 0", color: PROJECTED_LABEL }}>
          {t("The current month is split:")} <strong>{t("fact")}</strong> {t("is what was added or imported")}{kind === "expense" ? " " + t("(a positive amount in any category except Salary and Rewards is a refund and is subtracted here)") : ""},{" "}
          <strong>{t("plan")}</strong> {t("is the month's forecast minus fact")}{kind === "expense" ? " " + t("(shown negative, like the other expense amounts)") : ""}.{" "}
          <span style={{ color: NEGATIVE_FUTURE_VALUE }}>{t("Pink")}</span> {t("means fact is already greater than the forecast. The row under Total adds the fact and plan totals")}{kind === "expense" ? "; " + t("a thick red border means it is higher than income's Fact + Plan") : ""}. {t("Click a plan value to adjust what you still expect this month (")}<strong>*</strong> {t("marks an adjusted one; clear it to go back to the calculated forecast).")}
        </p>
      )}
      {unit === "month" && (
        <CategoryPieDialog
          open={pieMonth !== null}
          onClose={() => setPieMonth(null)}
          title={`${t(title)} · ${pieMonth ? monthLabel(pieMonth, unit) : ""}`}
          kind={kind}
          fact={pieMonth === splitKey || pieMonth === null ? pieFact : monthAmounts(pieMonth)}
          plan={pieMonth === splitKey ? piePlan : undefined}
          note={pieMonth !== null && pieMonth !== splitKey && projectedMonths.has(pieMonth) ? t("This month is in the future: a forecast from {source}, plus any transactions you have already dated in it.", { source: projectionSource }) : undefined}
          month={pieMonth ?? ""}
          items={pieMonth === splitKey ? currentItems : forecastItems.filter((i) => pieMonth !== null && i.date.startsWith(pieMonth))}
          isAdjusted={pieMonth === splitKey ? isAdjusted : () => false}
        />
      )}
    </section>
  );
}
