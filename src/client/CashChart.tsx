import { useId } from "react";
import { cardStyle } from "./cardStyle";
import { buildChart, type ChartLayout } from "./chart";
import { UNITS, type Unit } from "./period";
import { ForecastMonthsField } from "./ForecastMonthsField";
import { NEGATIVE_FUTURE_VALUE, PROJECTED_LABEL, PROJECTED_VALUE, fmt, monthLabel } from "./tableStyles";

const LAYOUT: ChartLayout = { width: 720, height: 300, left: 72, right: 30, top: 14, bottom: 40 };
// How far back the line starts, when there is data: 6 months, 12 weeks or 30 days before the current one.
const PAST = { month: 6, week: 12, day: 30 };
const MAX_DOTS = 40; // beyond this the dots are hidden (hover targets stay)

const axisLabel = (cents: number, step: number) =>
  step >= 100
    ? (cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })
    : (cents / 100).toFixed(2);

export function CashChart({
  months,
  cash,
  currentMonth,
  accountName,
  unit = "month",
  onUnitChange,
  forecastText,
  onForecastTextChange,
  onForecastBlur,
}: {
  months: string[];
  cash: Map<string, number>;
  currentMonth: string;
  unit?: Unit;
  /** The account the line shows (or all accounts). */
  accountName: string;
  /** The same "Show by" choice as in the forecast settings: changing it here changes it for the whole page. */
  onUnitChange: (unit: Unit) => void;
  /** The same "Number of months for forecast" value as in the forecast settings. */
  forecastText: string;
  onForecastTextChange: (text: string) => void;
  onForecastBlur: () => void;
}) {
  const showBy = (
    <div style={{ display: "flex", alignItems: "center", columnGap: 24, rowGap: 6, flexWrap: "wrap" }}>
    <ForecastMonthsField text={forecastText} onTextChange={onForecastTextChange} onBlur={onForecastBlur} compact />
    <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <strong>Show by</strong>
      <select aria-label="Show by (chart)" value={unit} onChange={(e) => onUnitChange(e.target.value as Unit)}>
        {UNITS.map((u) => (
          <option key={u.value} value={u.value}>
            {u.label}
          </option>
        ))}
      </select>
    </label>
    </div>
  );
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  // Some past periods, the current one, then every future one.
  const past = months.filter((m) => m < currentMonth).slice(-PAST[unit]);
  const data = [...past, ...months.filter((m) => m >= currentMonth)].map((m) => ({ month: m, value: cash.get(m) ?? 0 }));
  const nowIndex = past.length;
  const future = data.filter((d) => d.month > currentMonth);

  if (future.length === 0) {
    return (
      <section aria-label="Account flow" style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>
          Account flow <span style={{ fontSize: 16, fontWeight: "normal", color: "#555" }}>· {accountName}</span>
        </h2>
        {showBy}
      </div>
        <p>Nothing to chart yet. Add Monthly payments or Income, and set the number of forecast months.</p>
      </section>
    );
  }

  const chart = buildChart(data, LAYOUT);
  const step = chart.ticks.length > 1 ? chart.ticks[1] - chart.ticks[0] : 100;
  const lowest = future.reduce((a, b) => (b.value < a.value ? b : a));
  const highest = future.reduce((a, b) => (b.value > a.value ? b : a));
  const last = future[future.length - 1];
  const dot = (v: number) => (v < 0 ? NEGATIVE_FUTURE_VALUE : PROJECTED_VALUE);
  const aboveId = `${uid}above`;
  const belowId = `${uid}below`;
  const { width, height } = LAYOUT;

  return (
    <section aria-label="Account flow" style={cardStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 8 }}>
        <h2 style={{ margin: 0 }}>
          Account flow <span style={{ fontSize: 16, fontWeight: "normal", color: "#555" }}>· {accountName}</span>
        </h2>
        {showBy}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: "100%", height: "auto", display: "block" }}
        role="img"
        aria-label={`Account flow of ${accountName} from ${monthLabel(data[0].month, unit)} to ${monthLabel(last.month, unit)}. Lowest ${fmt(lowest.value)} in ${monthLabel(lowest.month, unit)}, highest ${fmt(highest.value)} in ${monthLabel(highest.month, unit)}.`}
      >
        <defs>
          <clipPath id={aboveId}>
            <rect x={0} y={0} width={width} height={chart.zeroY} />
          </clipPath>
          <clipPath id={belowId}>
            <rect x={0} y={chart.zeroY} width={width} height={height - chart.zeroY} />
          </clipPath>
        </defs>

        {chart.ticks.map((t, i) => (
          <g key={t}>
            <line x1={chart.plot.x0} x2={chart.plot.x1} y1={chart.tickYs[i]} y2={chart.tickYs[i]} stroke="#e5e7eb" />
            <text x={chart.plot.x0 - 8} y={chart.tickYs[i]} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="#444">
              {axisLabel(t, step)}
            </text>
          </g>
        ))}

        <path d={chart.area} fill={PROJECTED_VALUE} fillOpacity={0.12} clipPath={`url(#${aboveId})`} />
        <path d={chart.area} fill={NEGATIVE_FUTURE_VALUE} fillOpacity={0.18} clipPath={`url(#${belowId})`} />
        <line x1={chart.plot.x0} x2={chart.plot.x1} y1={chart.zeroY} y2={chart.zeroY} stroke="#333" strokeWidth={1} />
        <path d={chart.line} fill="none" stroke={PROJECTED_VALUE} strokeWidth={2} clipPath={`url(#${aboveId})`} />
        <path d={chart.line} fill="none" stroke={NEGATIVE_FUTURE_VALUE} strokeWidth={2} clipPath={`url(#${belowId})`} />

        {chart.xLabelIndexes.map((i) => (
          <text key={chart.points[i].month} x={chart.points[i].x} y={chart.plot.y1 + 18} textAnchor="middle" fontSize={11} fill={chart.points[i].month > currentMonth ? PROJECTED_LABEL : "#000"}>
            {monthLabel(chart.points[i].month, unit)}
          </text>
        ))}

        {nowIndex > 0 && (
          <line
            x1={chart.points[nowIndex].x}
            x2={chart.points[nowIndex].x}
            y1={chart.plot.y0}
            y2={chart.plot.y1}
            stroke="#999"
            strokeDasharray="4 4"
          />
        )}
        {chart.points.map((p, i) => (
          <g key={p.month} data-month={p.month}>
            {chart.points.length <= MAX_DOTS && (
              <circle
                cx={p.x}
                cy={p.y}
                r={i === nowIndex ? 4.5 : 3.5}
                fill={i === nowIndex ? "#000" : i < nowIndex ? "#777" : dot(p.value)}
                stroke="#fff"
                strokeWidth={1.5}
              />
            )}
            <circle cx={p.x} cy={p.y} r={8} fill="transparent">
              <title>{`${monthLabel(p.month, unit)}: ${fmt(p.value)}${i === nowIndex ? ` (current ${unit})` : i < nowIndex ? " (past)" : ""}`}</title>
            </circle>
          </g>
        ))}
      </svg>
      <p style={{ fontSize: 13, margin: "6px 0 0", color: PROJECTED_LABEL }}>
        From the current {unit} on, the lowest is {fmt(lowest.value)} in {monthLabel(lowest.month, unit)} and the highest is{" "}
        {fmt(highest.value)} in {monthLabel(highest.month, unit)}. Last {unit}: {fmt(last.value)} in {monthLabel(last.month, unit)}.
        The black dot is the current {unit}, grey dots are past ones (the dashed line marks where the past ends); pink
        marks cash below zero. Hover a point for its value.
      </p>
    </section>
  );
}
