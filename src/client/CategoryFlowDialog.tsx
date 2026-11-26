import { useEffect, useState } from "react";
import { Dialog } from "./Dialog";
import { buildChart, type ChartLayout } from "./chart";
import { DEFAULT_PAST_PERIODS, MAX_PAST_PERIODS, flowSeries, flowWindow, type FlowRow } from "./categoryFlow";
import { UNITS, keyOf, labelOf, rangeText, todayIso, type Unit } from "./period";
import { fmt } from "./tableStyles";

/** What the dialog charts: a category, or one of its subcategories. */
export type FlowTarget = {
  categoryId: number;
  categoryName: string;
  subcategoryId?: number;
  subcategoryName?: string;
};

const LAYOUT: ChartLayout = { width: 720, height: 280, left: 72, right: 30, top: 14, bottom: 40 };
const POSITIVE = "#333"; // money in
const NEGATIVE = "#b00020"; // money out (the same red as negative amounts in the tables)
const NOW_BAND = "#eef0f2"; // the current period gets the light grey the tables use
const axisLabel = (cents: number, step: number) =>
  step >= 100 ? (cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 }) : (cents / 100).toFixed(2);

/**
 * Column chart of one category's (or subcategory's) net amount in each month, week or day, over the last few
 * periods and the current one. Expenses are negative, income positive, like in the tables.
 */
export function CategoryFlowDialog({ target, onClose }: { target: FlowTarget | null; onClose: () => void }) {
  const title = target
    ? target.subcategoryName
      ? `${target.categoryName} › ${target.subcategoryName} · details`
      : `${target.categoryName} · details`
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
        if (!cancelled) setError("Failed to load the amounts.");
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
  const data = series.map((s) => ({ month: s.key, value: s.value }));
  const nowIndex = data.length - 1;
  const chart = ready && data.length > 0 ? buildChart(data, LAYOUT) : null;
  const step = chart && chart.ticks.length > 1 ? chart.ticks[1] - chart.ticks[0] : 100;
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const lowest = data.length ? data.reduce((a, b) => (b.value < a.value ? b : a)) : null;
  const highest = data.length ? data.reduce((a, b) => (b.value > a.value ? b : a)) : null;
  // One slot per period; a column is centred in its slot and reaches from the zero line to the value.
  const slot = chart ? (chart.plot.x1 - chart.plot.x0) / data.length : 0;
  const barWidth = Math.max(1, Math.min(48, slot * 0.7));
  const slotX = (i: number) => (chart ? chart.plot.x0 + slot * (i + 0.5) : 0);
  const { width, height } = LAYOUT;
  const name = target.subcategoryName ?? target.categoryName;
  const noun = unit === "month" ? "month" : unit;

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", columnGap: 24, rowGap: 6, flexWrap: "wrap", marginBottom: 10, fontSize: 14 }}>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }} title={`1 to ${MAX_PAST_PERIODS}, default ${DEFAULT_PAST_PERIODS}`}>
          <strong>Number of periods for past back</strong>
          <input
            type="number"
            min={1}
            max={MAX_PAST_PERIODS}
            step={1}
            value={countText}
            aria-label="Number of periods for past back"
            style={{ width: 60 }}
            onChange={(e) => changeCount(e.target.value)}
            onBlur={() => setCountText(String(count))}
          />
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <strong>Show by</strong>
          <select aria-label="Show by" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
            {UNITS.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <p style={{ color: "crimson", margin: "0 0 8px" }}>{error}</p>}
      {!ready && !error && <p>Loading…</p>}
      {chart && (
        <>
          <svg
            viewBox={`0 0 ${width} ${height}`}
            style={{ width: "100%", height: "auto", display: "block" }}
            role="img"
            aria-label={`${name} per ${noun}, ${data.length} ${noun}s up to the current one. Total ${fmt(total)}.`}
          >
            <rect data-now x={chart.plot.x0 + slot * nowIndex} y={chart.plot.y0} width={slot} height={chart.plot.y1 - chart.plot.y0} fill={NOW_BAND} />
            {chart.ticks.map((t, i) => (
              <g key={t}>
                <line x1={chart.plot.x0} x2={chart.plot.x1} y1={chart.tickYs[i]} y2={chart.tickYs[i]} stroke="#e5e7eb" />
                <text x={chart.plot.x0 - 8} y={chart.tickYs[i]} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="#444">
                  {axisLabel(t, step)}
                </text>
              </g>
            ))}
            <line x1={chart.plot.x0} x2={chart.plot.x1} y1={chart.zeroY} y2={chart.zeroY} stroke="#333" strokeWidth={1} />
            {chart.xLabelIndexes.map((i) => (
              <text key={chart.points[i].month} x={slotX(i)} y={chart.plot.y1 + 18} textAnchor="middle" fontSize={11} fill="#000">
                {labelOf(chart.points[i].month, unit)}
              </text>
            ))}
            {chart.points.map((pt, i) => {
              const top = Math.min(pt.y, chart.zeroY);
              const h = Math.abs(pt.y - chart.zeroY);
              return (
                <g key={pt.month} data-period={pt.month}>
                  {pt.value !== 0 && (
                    <rect
                      data-bar
                      x={slotX(i) - barWidth / 2}
                      y={top}
                      width={barWidth}
                      height={Math.max(1, h)}
                      fill={pt.value < 0 ? NEGATIVE : POSITIVE}
                      stroke={i === nowIndex ? "#000" : "none"}
                      strokeWidth={1.5}
                    />
                  )}
                  <rect x={chart.plot.x0 + slot * i} y={chart.plot.y0} width={slot} height={chart.plot.y1 - chart.plot.y0} fill="transparent">
                    <title>{`${rangeText(pt.month, unit)}: ${fmt(pt.value)}${i === nowIndex ? ` (current ${noun})` : ""}`}</title>
                  </rect>
                </g>
              );
            })}
          </svg>
          <p style={{ fontSize: 13, margin: "6px 0 0", color: "#0b2a6f" }}>
            {name}: {fmt(total)} in total over {data.length} {noun}s (average {fmt(Math.round(total / data.length))} per {noun}).
            Lowest {fmt(lowest!.value)} in {labelOf(lowest!.month, unit)}, highest {fmt(highest!.value)} in{" "}
            {labelOf(highest!.month, unit)}. Real transactions only, expenses negative. The grey band is the current {noun}. Hover a
            column for its value.
          </p>
        </>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <button onClick={onClose}>Close</button>
      </div>
    </>
  );
}
