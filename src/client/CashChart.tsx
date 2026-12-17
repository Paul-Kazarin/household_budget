import { useId, type ReactNode } from "react";
import { cardStyle } from "./cardStyle";
import { buildChart, type ChartLayout } from "./chart";
import { type Unit } from "./period";
import { NEGATIVE_FUTURE_VALUE, PROJECTED_LABEL, PROJECTED_VALUE, fmt, monthLabel } from "./tableStyles";
import { SectionTitle, useSection } from "./sections";
import { CASH_ACCOUNTS } from "./CashflowTable";
import { t } from "./i18n";

const LAYOUT: ChartLayout = { width: 720, height: 300, left: 72, right: 30, top: 14, bottom: 40 };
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
  accounts = [],
  cashOption = false,
  accountId = null,
  onAccountChange,
  unit = "month",
  pastPeriods,
  controls,
}: {
  months: string[];
  cash: Map<string, number>;
  currentMonth: string;
  unit?: Unit;
  /** How many periods before the current one to show (as far back as there is data). */
  pastPeriods: number;
  /** The account the line shows (or all accounts). */
  accountName: string;
  /** What the account name's dropdown offers (the same choices as the Account flow row of the Cashflow table). */
  accounts?: { id: number; name: string }[];
  cashOption?: boolean;
  accountId?: number | typeof CASH_ACCOUNTS | null;
  onAccountChange?: (id: number | typeof CASH_ACCOUNTS) => void;
  /** "Number of periods for forecast" and "Show by", shown in the heading. */
  controls: ReactNode;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const { id, open, toggle } = useSection("Account flow");
  // The account shown, as a dropdown (it and the one in the Cashflow table are the same choice).
  const picker =
    onAccountChange && accounts.length > 0 ? (
      <span style={{ fontSize: 16, fontWeight: "normal", marginLeft: 8 }}>
        <span style={{ color: "var(--muted)" }}>· </span>
        <select
          aria-label={t("Account shown in the chart")}
          value={accountId ?? ""}
          onChange={(e) => onAccountChange(e.target.value === CASH_ACCOUNTS ? CASH_ACCOUNTS : Number(e.target.value))}
          style={{ fontSize: 14, maxWidth: 220 }}
        >
          {cashOption && <option value={CASH_ACCOUNTS}>{t("Cash accounts")}</option>}
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </span>
    ) : (
      <span style={{ fontSize: 16, fontWeight: "normal", color: "var(--muted)", marginLeft: 8 }}>· {accountName}</span>
    );
  // Some past periods, the current one, then every future one.
  const past = months.filter((m) => m < currentMonth).slice(pastPeriods > 0 ? -pastPeriods : months.length);
  const data = [...past, ...months.filter((m) => m >= currentMonth)].map((m) => ({ month: m, value: cash.get(m) ?? 0 }));
  const nowIndex = past.length;
  const future = data.filter((d) => d.month > currentMonth);

  if (future.length === 0) {
    return (
      <section aria-label={t("Account flow")} style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: open ? 8 : 0 }}>
        <SectionTitle id={id} open={open} onToggle={toggle} style={{ margin: 0 }} extra={picker}>
          {t("Account flow")}
        </SectionTitle>
        {open && controls}
      </div>
        {open && <p>{t("Nothing to chart yet. Add Spending - Recurring Payments or Earnings - Income (Net), and set the number of forecast months.")}</p>}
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
    <section aria-label={t("Account flow")} style={cardStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: open ? 8 : 0 }}>
        <SectionTitle id={id} open={open} onToggle={toggle} style={{ margin: 0 }} extra={picker}>
          {t("Account flow")}
        </SectionTitle>
        {open && controls}
      </div>
      {open && (
        <>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: "100%", height: "auto", display: "block" }}
        role="img"
        aria-label={t("Account flow of {name} from {from} to {to}. Lowest {low} in {lowMonth}, highest {high} in {highMonth}.", { name: accountName, from: monthLabel(data[0].month, unit), to: monthLabel(last.month, unit), low: fmt(lowest.value), lowMonth: monthLabel(lowest.month, unit), high: fmt(highest.value), highMonth: monthLabel(highest.month, unit) })}
      >
        <defs>
          <clipPath id={aboveId}>
            <rect x={0} y={0} width={width} height={chart.zeroY} />
          </clipPath>
          <clipPath id={belowId}>
            <rect x={0} y={chart.zeroY} width={width} height={height - chart.zeroY} />
          </clipPath>
        </defs>

        {chart.ticks.map((ty, i) => (
          <g key={ty}>
            <line x1={chart.plot.x0} x2={chart.plot.x1} y1={chart.tickYs[i]} y2={chart.tickYs[i]} stroke="var(--grid)" />
            <text x={chart.plot.x0 - 8} y={chart.tickYs[i]} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--subtle)">
              {axisLabel(ty, step)}
            </text>
          </g>
        ))}

        <path d={chart.area} fill={PROJECTED_VALUE} fillOpacity={0.12} clipPath={`url(#${aboveId})`} />
        <path d={chart.area} fill={NEGATIVE_FUTURE_VALUE} fillOpacity={0.18} clipPath={`url(#${belowId})`} />
        <line x1={chart.plot.x0} x2={chart.plot.x1} y1={chart.zeroY} y2={chart.zeroY} stroke="var(--text2)" strokeWidth={1} />
        <path d={chart.line} fill="none" stroke={PROJECTED_VALUE} strokeWidth={2} clipPath={`url(#${aboveId})`} />
        <path d={chart.line} fill="none" stroke={NEGATIVE_FUTURE_VALUE} strokeWidth={2} clipPath={`url(#${belowId})`} />

        {chart.xLabelIndexes.map((i) => (
          <text key={chart.points[i].month} x={chart.points[i].x} y={chart.plot.y1 + 18} textAnchor="middle" fontSize={11} fill={chart.points[i].month > currentMonth ? PROJECTED_LABEL : "var(--text)"}>
            {monthLabel(chart.points[i].month, unit)}
          </text>
        ))}

        {nowIndex > 0 && (
          <line
            x1={chart.points[nowIndex].x}
            x2={chart.points[nowIndex].x}
            y1={chart.plot.y0}
            y2={chart.plot.y1}
            stroke="var(--line)"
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
                fill={i === nowIndex ? "var(--text)" : i < nowIndex ? "var(--faint)" : dot(p.value)}
                stroke="var(--card)"
                strokeWidth={1.5}
              />
            )}
            <circle cx={p.x} cy={p.y} r={8} fill="transparent">
              <title>{`${monthLabel(p.month, unit)}: ${fmt(p.value)}${i === nowIndex ? ` (${t("current {unit}", { unit: t(unit) })})` : i < nowIndex ? ` (${t("past")})` : ""}`}</title>
            </circle>
          </g>
        ))}
      </svg>
      <p style={{ fontSize: 13, margin: "6px 0 0", color: PROJECTED_LABEL }}>
        {t("From the current {unit} on, the lowest is {low} in {lowMonth} and the highest is {high} in {highMonth}. Last {unit}: {last} in {lastMonth}. The black dot is the current {unit}, grey dots are past ones (the dashed line marks where the past ends); pink marks cash below zero. Hover a point for its value.", { unit: t(unit), low: fmt(lowest.value), lowMonth: monthLabel(lowest.month, unit), high: fmt(highest.value), highMonth: monthLabel(highest.month, unit), last: fmt(last.value), lastMonth: monthLabel(last.month, unit) })}
      </p>
        </>
      )}
    </section>
  );
}
