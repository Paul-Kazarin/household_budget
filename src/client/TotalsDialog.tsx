import { useState } from "react";
import { Dialog } from "./Dialog";
import { buildChart, type ChartLayout } from "./chart";
import { labelOf, rangeText, type Unit } from "./period";
import { fmt } from "./tableStyles";
import { t, unitName } from "./i18n";

const LAYOUT: ChartLayout = { width: 760, height: 300, left: 72, right: 30, top: 14, bottom: 40 };
const BASE_COUNTS = [0, 1, 2, 3, 6, 12, 24, 36, 60];
const axisLabel = (cents: number, step: number) =>
  step >= 100 ? (cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 }) : (cents / 100).toFixed(2);

/** The choices of the two dropdowns: the usual counts that fit, and "All" for everything there is. */
export function countOptions(available: number): { value: number; label: string }[] {
  const out = BASE_COUNTS.filter((n) => n < available).map((n) => ({ value: n, label: String(n) }));
  out.push({ value: available, label: available === 0 ? "0" : t("All ({n})", { n: available }) });
  return out;
}
/** The default for a dropdown: the wanted count, or as many as there are. */
export const defaultCount = (wanted: number, available: number) => Math.min(wanted, available);

/**
 * Column chart of the Expenses total and the Income total of each period: some periods back (real amounts), the
 * current period, and some periods forward (forecast, plus anything already dated there). The periods are the ones
 * the tables show (months, weeks or days). Both series are drawn by size, so they can be compared; the tooltips give
 * the signed amounts (expenses are negative, like in the tables).
 */
export function TotalsDialog({
  open,
  onClose,
  unit,
  keys,
  currentKey,
  expenses,
  income,
}: {
  open: boolean;
  onClose: () => void;
  unit: Unit;
  /** Every period the tables show, oldest first, including the current one. */
  keys: string[];
  currentKey: string;
  /** The Expenses and Income totals of a period in cents (expenses negative). The current period is Fact + Plan. */
  expenses: (key: string) => number;
  income: (key: string) => number;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={t("Expenses and income totals · by {unit}", { unit: t(unit) })} width={860}>
      {open && <Body unit={unit} keys={keys} currentKey={currentKey} expenses={expenses} income={income} onClose={onClose} />}
    </Dialog>
  );
}

// Rendered only while open, so the choices start from their defaults each time.
function Body({
  unit,
  keys,
  currentKey,
  expenses,
  income,
  onClose,
}: {
  unit: Unit;
  keys: string[];
  currentKey: string;
  expenses: (key: string) => number;
  income: (key: string) => number;
  onClose: () => void;
}) {
  const now = Math.max(0, keys.indexOf(currentKey));
  const pastAvail = now;
  const futureAvail = keys.length - 1 - now;
  const wanted = unit === "month" ? 6 : unit === "week" ? 12 : 30;
  const [back, setBack] = useState(defaultCount(wanted, pastAvail));
  const [ahead, setAhead] = useState(defaultCount(wanted, futureAvail));
  const shown = keys.slice(Math.max(0, now - back), now + ahead + 1);
  const nowIndex = shown.indexOf(currentKey);
  const rows = shown.map((key) => ({ key, e: expenses(key), i: income(key) }));
  const noun = unit;
  const chart = rows.length
    ? buildChart(
        rows.flatMap((r, n) => [
          { month: `${n}e`, value: Math.abs(r.e) },
          { month: `${n}i`, value: Math.abs(r.i) },
        ]),
        LAYOUT
      )
    : null;
  const step = chart && chart.ticks.length > 1 ? chart.ticks[1] - chart.ticks[0] : 100;
  const slot = chart ? (chart.plot.x1 - chart.plot.x0) / rows.length : 0;
  const barWidth = Math.max(1, Math.min(26, slot * 0.36));
  const slotX = (n: number) => (chart ? chart.plot.x0 + slot * (n + 0.5) : 0);
  const yOf = (value: number) => (chart ? chart.zeroY - (chart.zeroY - chart.plot.y0) * (Math.abs(value) / (chart.domain[1] || 1)) : 0);
  const sumE = rows.reduce((s, r) => s + r.e, 0);
  const sumI = rows.reduce((s, r) => s + r.i, 0);
  const labelIdx = chart ? (() => {
    const count = rows.length;
    if (count <= 8) return [...Array(count).keys()];
    const stepN = Math.ceil((count - 1) / 7);
    const out: number[] = [];
    for (let n = 0; n < count; n += stepN) out.push(n);
    if (!out.includes(nowIndex)) out.push(nowIndex);
    return out;
  })() : [];
  const { width, height } = LAYOUT;
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", columnGap: 24, rowGap: 6, flexWrap: "wrap", marginBottom: 10, fontSize: 14 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <strong>{t("Periods back (fact)")}</strong>
          <select aria-label={t("Periods back")} value={back} onChange={(e) => setBack(Number(e.target.value))}>
            {countOptions(pastAvail).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <strong>{t("Periods forward (plan)")}</strong>
          <select aria-label={t("Periods forward")} value={ahead} onChange={(e) => setAhead(Number(e.target.value))}>
            {countOptions(futureAvail).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <span style={{ display: "flex", gap: 14, alignItems: "center", fontSize: 13 }}>
          <span><span data-legend="expenses" style={{ display: "inline-block", width: 12, height: 12, background: "var(--neg)", borderRadius: 2, marginRight: 5, verticalAlign: "-1px" }} />{t("Expenses")}</span>
          <span><span data-legend="income" style={{ display: "inline-block", width: 12, height: 12, background: "var(--income)", borderRadius: 2, marginRight: 5, verticalAlign: "-1px" }} />{t("Income")}</span>
        </span>
      </div>
      {chart && (
        <>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            style={{ width: "100%", height: "auto", display: "block" }}
            role="img"
            aria-label={t("Expenses and income per {noun}, {n} {nouns}. Expenses {e}, income {i}.", { noun: t(noun), n: rows.length, nouns: unitName(noun, rows.length), e: fmt(sumE), i: fmt(sumI) })}
          >
            <rect data-now x={chart.plot.x0 + slot * nowIndex} y={chart.plot.y0} width={slot} height={chart.plot.y1 - chart.plot.y0} fill="var(--now)" />
            {chart.ticks.map((ty, k) => (
              <g key={ty}>
                <line x1={chart.plot.x0} x2={chart.plot.x1} y1={chart.tickYs[k]} y2={chart.tickYs[k]} stroke="var(--grid)" />
                <text x={chart.plot.x0 - 8} y={chart.tickYs[k]} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--subtle)">
                  {axisLabel(ty, step)}
                </text>
              </g>
            ))}
            <line x1={chart.plot.x0} x2={chart.plot.x1} y1={chart.zeroY} y2={chart.zeroY} stroke="var(--text2)" strokeWidth={1} />
            {labelIdx.map((n) => (
              <text key={rows[n].key} x={slotX(n)} y={chart.plot.y1 + 18} textAnchor="middle" fontSize={11} fill={n > nowIndex ? "var(--fclabel)" : "var(--text)"}>
                {labelOf(rows[n].key, unit)}
              </text>
            ))}
            {rows.map((r, n) => {
              const future = n > nowIndex;
              const bar = (kind: "e" | "i", value: number, dx: number) =>
                value !== 0 ? (
                  <rect
                    data-bar={kind === "e" ? "expenses" : "income"}
                    x={slotX(n) + dx}
                    y={yOf(value)}
                    width={barWidth}
                    height={Math.max(1, chart.zeroY - yOf(value))}
                    fill={kind === "e" ? "var(--neg)" : "var(--income)"}
                    opacity={future ? 0.55 : 1}
                  />
                ) : null;
              return (
                <g key={r.key} data-period={r.key}>
                  {bar("e", r.e, -barWidth - 1)}
                  {bar("i", r.i, 1)}
                  <rect x={chart.plot.x0 + slot * n} y={chart.plot.y0} width={slot} height={chart.plot.y1 - chart.plot.y0} fill="transparent">
                    <title>{`${rangeText(r.key, unit)}${n === nowIndex ? ` (${t("current {noun}: fact + plan", { noun: t(noun) })})` : future ? ` (${t("plan")})` : ` (${t("fact")})`}\n${t("Expenses")} ${fmt(r.e)}\n${t("Income")} ${fmt(r.i)}\n${t("Net")} ${fmt(r.i + r.e)}`}</title>
                  </rect>
                </g>
              );
            })}
          </svg>
          <p style={{ fontSize: 13, margin: "6px 0 0", color: "var(--fclabel)" }}>
            {t("Over these {n} {nouns}: income {i}, expenses {e}, net {net}. Past {pastNouns} are what really happened. The current {noun} (grey band) is Fact + Plan. Lighter columns are plan: the forecast from Spending - Recurring Payments and Earnings - Income (Net), plus anything already dated there. Both are drawn by size so you can compare them; hover a pair for the exact amounts (expenses are negative). How far forward you can go follows \"Number of periods for forecast\".", { n: rows.length, nouns: unitName(noun, rows.length), i: fmt(sumI), e: fmt(sumE), net: fmt(sumI + sumE), pastNouns: unitName(noun, 5), noun: t(noun) })}
          </p>
        </>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <button onClick={onClose}>{t("Close")}</button>
      </div>
    </>
  );
}
