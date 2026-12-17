import { useEffect, useState } from "react";
import { Dialog } from "./Dialog";
import { buildChart, type ChartLayout } from "./chart";
import { DEFAULT_PAST_PERIODS, MAX_PAST_PERIODS, flowSeries, flowWindow, type FlowRow } from "./categoryFlow";
import { UNITS, keyOf, labelOf, rangeText, todayIso, type Unit } from "./period";
import { fmt } from "./tableStyles";
import { t, unitName } from "./i18n";

/** What the dialog charts: a category, or one of its subcategories. */
export type FlowTarget = {
  categoryId: number;
  categoryName: string;
  subcategoryId?: number;
  subcategoryName?: string;
};

const LAYOUT: ChartLayout = { width: 720, height: 280, left: 72, right: 30, top: 14, bottom: 40 };
const POSITIVE = "var(--text2)"; // money in
const NEGATIVE = "var(--neg)"; // money out (the same red as negative amounts in the tables)
const NOW_BAND = "var(--now)"; // the current period gets the light grey the tables use
const axisLabel = (cents: number, step: number) =>
  step >= 100 ? (cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 }) : (cents / 100).toFixed(2);

/**
 * Column chart of one category's (or subcategory's) net amount in each month, week or day, over the last few
 * periods and the current one. Expenses are negative, income positive, like in the tables.
 */
export function CategoryFlowDialog({ target, onClose }: { target: FlowTarget | null; onClose: () => void }) {
  const title = target
    ? target.subcategoryName
      ? `${target.categoryName} › ${target.subcategoryName} · ${t("details")}`
      : `${target.categoryName} · ${t("details")}`
    : "";
  return (
    <Dialog open={target !== null} onClose={onClose} title={title} width={800}>
      {target && <Details target={target} onClose={onClose} />}
    </Dialog>
  );
}

// Rendered only while the dialog is open, so its settings start from the defaults each time.
function Details({ target, onClose }: { target: FlowTarget; onClose: () => void }) {
  const [unit, setUnit] = useState<Unit>("month");
  // What is typed may be empty or half-typed; `count` is the last valid number, which is the one in use.
  const [countText, setCountText] = useState(String(DEFAULT_PAST_PERIODS));
  const [count, setCount] = useState(DEFAULT_PAST_PERIODS);
  const [rows, setRows] = useState<FlowRow[] | null>(null);
  const [loaded, setLoaded] = useState("");
  const [error, setError] = useState("");

  const currentKey = keyOf(todayIso(new Date()), unit);
  const win = flowWindow(currentKey, unit, count);
  const request = `${target.categoryId}|${target.subcategoryId ?? ""}|${win.period}|${win.from}|${win.to}`;

  useEffect(() => {
    let cancelled = false;
    const q = new URLSearchParams({ category_id: String(target.categoryId), period: win.period, from: win.from, to: win.to });
    if (target.subcategoryId !== undefined) q.set("subcategory_id", String(target.subcategoryId));
    fetch(`/api/category-flow?${q}`)
      .then((r): Promise<FlowRow[]> => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
      .then((list) => {
        if (cancelled) return;
        setRows(list);
        setLoaded(request);
        setError("");
      })
      .catch(() => {
        if (!cancelled) setError(t("Failed to load the amounts."));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const changeCount = (text: string) => {
    const n = Number(text);
    if (text !== "" && Number.isInteger(n) && n > MAX_PAST_PERIODS) {
      setCountText(String(MAX_PAST_PERIODS));
      setCount(MAX_PAST_PERIODS);
      return;
    }
    setCountText(text);
    if (text !== "" && Number.isInteger(n) && n >= 1) setCount(n);
  };

  const ready = rows !== null && loaded === request;
  const series = ready ? flowSeries(rows, win.keys, unit) : [];
  // `data` keeps the real (signed) amounts. The chart draws their size, so every column rises from the bottom:
  // money out (negative) and money in (positive) differ by colour, not by direction.
  const data = series.map((s) => ({ month: s.key, value: s.value }));
  const nowIndex = data.length - 1;
  const chart = ready && data.length > 0 ? buildChart(data.map((d) => ({ month: d.month, value: Math.abs(d.value) })), LAYOUT) : null;
  const step = chart && chart.ticks.length > 1 ? chart.ticks[1] - chart.ticks[0] : 100;
  const total = data.reduce((sum, d) => sum + d.value, 0);
  // The period with the biggest amount, by size (a -300.00 beats a +200.00).
  const largest = data.length ? data.reduce((a, b) => (Math.abs(b.value) > Math.abs(a.value) ? b : a)) : null;
  // One slot per period; a column is centred in its slot and rises from the baseline to the size of the amount.
  const slot = chart ? (chart.plot.x1 - chart.plot.x0) / data.length : 0;
  const barWidth = Math.max(1, Math.min(48, slot * 0.7));
  const slotX = (i: number) => (chart ? chart.plot.x0 + slot * (i + 0.5) : 0);
  const { width, height } = LAYOUT;
  const name = target.subcategoryName ?? target.categoryName;
  const noun = unit === "month" ? "month" : unit;

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", columnGap: 24, rowGap: 6, flexWrap: "wrap", marginBottom: 10, fontSize: 14 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }} title={t("1 to {max}, default {def}", { max: MAX_PAST_PERIODS, def: DEFAULT_PAST_PERIODS })}>
          <strong>{t("Number of periods for past back")}</strong>
          <input
            type="number"
            min={1}
            max={MAX_PAST_PERIODS}
            step={1}
            value={countText}
            aria-label={t("Number of periods for past back")}
            style={{ width: 60 }}
            onChange={(e) => changeCount(e.target.value)}
            onBlur={() => setCountText(String(count))}
          />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <strong>{t("Show by")}</strong>
          <select aria-label={t("Show by")} value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            {UNITS.map((u) => (
              <option key={u.value} value={u.value}>
                {t(u.label)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <p style={{ color: "var(--err)", margin: "0 0 8px" }}>{error}</p>}
      {!ready && !error && <p>{t("Loading…")}</p>}
      {chart && (
        <>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            style={{ width: "100%", height: "auto", display: "block" }}
            role="img"
            aria-label={t("{name} per {noun} by size, {n} {nouns} up to the current one. Total {total}.", { name, noun: t(noun), n: data.length, nouns: unitName(noun, data.length), total: fmt(total) })}
          >
            <rect data-now x={chart.plot.x0 + slot * nowIndex} y={chart.plot.y0} width={slot} height={chart.plot.y1 - chart.plot.y0} fill={NOW_BAND} />
            {chart.ticks.map((ty, i) => (
              <g key={ty}>
                <line x1={chart.plot.x0} x2={chart.plot.x1} y1={chart.tickYs[i]} y2={chart.tickYs[i]} stroke="var(--grid)" />
                <text x={chart.plot.x0 - 8} y={chart.tickYs[i]} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--subtle)">
                  {axisLabel(ty, step)}
                </text>
              </g>
            ))}
            <line x1={chart.plot.x0} x2={chart.plot.x1} y1={chart.zeroY} y2={chart.zeroY} stroke="var(--text2)" strokeWidth={1} />
            {chart.xLabelIndexes.map((i) => (
              <text key={chart.points[i].month} x={slotX(i)} y={chart.plot.y1 + 18} textAnchor="middle" fontSize={11} fill="var(--text)">
                {labelOf(chart.points[i].month, unit)}
              </text>
            ))}
            {chart.points.map((pt, i) => {
              const amount = data[i].value; // signed
              const h = chart.zeroY - pt.y;
              return (
                <g key={pt.month} data-period={pt.month}>
                  {amount !== 0 && (
                    <rect
                      data-bar
                      x={slotX(i) - barWidth / 2}
                      y={pt.y}
                      width={barWidth}
                      height={Math.max(1, h)}
                      fill={amount < 0 ? NEGATIVE : POSITIVE}
                      stroke={i === nowIndex ? "var(--text)" : "none"}
                      strokeWidth={1.5}
                    />
                  )}
                  <rect x={chart.plot.x0 + slot * i} y={chart.plot.y0} width={slot} height={chart.plot.y1 - chart.plot.y0} fill="transparent">
                    <title>{`${rangeText(pt.month, unit)}: ${fmt(amount)}${i === nowIndex ? ` (${t("current {noun}", { noun: t(noun) })})` : ""}`}</title>
                  </rect>
                </g>
              );
            })}
          </svg>
          <p style={{ fontSize: 13, margin: "6px 0 0", color: "var(--fclabel)" }}>
            {t("{name}: {total} in total over {n} {nouns} (average {avg} per {noun}). Largest: {largest} in {largestMonth}. Real transactions only. Columns show the size of the amount:", { name, total: fmt(total), n: data.length, nouns: unitName(noun, data.length), avg: fmt(Math.round(total / data.length)), noun: t(noun), largest: fmt(largest!.value), largestMonth: labelOf(largest!.month, unit) })}{" "}
            <span style={{ color: NEGATIVE, fontWeight: "bold" }}>{t("red")}</span> {t("is money out (expenses, which are negative), dark is money in. The grey band is the current {noun}. Hover a column for the exact amount.", { noun: t(noun) })}
          </p>
        </>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <button onClick={onClose}>{t("Close")}</button>
      </div>
    </>
  );
}
