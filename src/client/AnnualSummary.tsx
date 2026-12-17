import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cardStyle } from "./cardStyle";
import { SectionTitle, useSection } from "./sections";
import { AnnualPieDialog, pieFor, type AnnualPie } from "./AnnualPieDialog";
import { NO_SUBCATEGORY, buildAnnual, type AnnualNode, type RealRow } from "./annual";
import { generateForecast, monthKey, type ForecastItem } from "./forecast";
import { fmt, NOW_BG, th, td } from "./tableStyles";
import { plural, t } from "./i18n";

type Props = {
  payments: Parameters<typeof generateForecast>[0]["payments"];
  sources: Parameters<typeof generateForecast>[0]["sources"];
  /** Changes whenever the page's data is reloaded, so the real totals are fetched again. */
  version: unknown;
  /** The whole current month's calculated forecast. */
  currentItems: ForecastItem[];
  /** The current month's Fact + Plan per category for one table, from the real monthly rows. */
  currentByCategory: (kind: "expense" | "income", monthlyRows: RealRow[]) => Map<string, number>;
};

const YEARS_AHEAD = 6;
const LABEL_W = 250;
type Line = { label: string; node: (a: { income: AnnualNode; expense: AnnualNode }) => AnnualNode | null; average: boolean; saldo?: boolean };
const LINES: Line[] = [
  { label: "Total year Income", node: (a) => a.income, average: false },
  { label: "Total year expenses", node: (a) => a.expense, average: false },
  { label: "Total year saldo", node: () => null, average: false, saldo: true },
  { label: "Average monthly income of the year", node: (a) => a.income, average: true },
  { label: "Average monthly expenses of the year", node: (a) => a.expense, average: true },
  { label: "Average monthly saldo of the year", node: () => null, average: true, saldo: true },
];

export function AnnualSummary({ payments, sources, version, currentItems, currentByCategory }: Props) {
  const { id, open, toggle } = useSection("Annual summary");
  const [rows, setRows] = useState<RealRow[] | null>(null);
  const [error, setError] = useState("");
  const [pie, setPie] = useState<AnnualPie | null>(null);
  // Which lines are opened up: "<line>" or "<line>|<category>".
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const flip = (key: string) =>
    setOpened((s) => {
      const n = new Set(s);
      if (!n.delete(key)) n.add(key);
      return n;
    });
  // Real totals per month, category and subcategory, whatever the page's Show by unit is. Only loaded while open.
  useEffect(() => {
    if (!open) return;
    let live = true;
    fetch("/api/summary?subcategories=1").then(async (res) => {
      if (!live) return;
      if (!res.ok) return setError(t("Could not load the annual summary."));
      setError("");
      setRows(await res.json());
    });
    return () => {
      live = false;
    };
  }, [open, version]);

  const annual = useMemo(() => {
    if (!open || !rows) return null;
    const today = new Date();
    const lastYear = today.getFullYear() + YEARS_AHEAD;
    const count = (lastYear - today.getFullYear()) * 12 + 12 - today.getMonth() - 1;
    const forecast = generateForecast({ payments, sources, today, count });
    return buildAnnual({
      realRows: rows,
      forecastItems: forecast.items,
      currentItems,
      currentMonth: monthKey(today),
      currentByCategory: { income: currentByCategory("income", rows), expense: currentByCategory("expense", rows) },
      lastYear,
    });
  }, [open, rows, payments, sources, currentItems, currentByCategory]);

  const columns = annual?.columns ?? [];
  // Scroll so the current year is in the middle when the table first appears (not again on later updates, which would
  // undo the user's own scrolling).
  const scroller = useRef<HTMLDivElement>(null);
  const centered = useRef(false);
  useLayoutEffect(() => {
    if (!annual) {
      centered.current = false;
      return;
    }
    const box = scroller.current;
    const head = box?.querySelector<HTMLElement>("th[data-current-year]");
    if (!box || !head || centered.current) return;
    centered.current = true;
    const boxRect = box.getBoundingClientRect();
    const headRect = head.getBoundingClientRect();
    // the first column stays in place, so the middle is that of the space to its right
    const label = box.querySelector<HTMLElement>("thead th")?.getBoundingClientRect().width ?? LABEL_W;
    box.scrollLeft += headRect.left - boxRect.left - (label + (boxRect.width - label - headRect.width) / 2);
  }, [annual]);
  const shade = (i: number) => (columns[i].current ? { background: NOW_BG } : {});
  // The pie of one cell: the categories (and their subcategories) behind it.
  const openPie = (line: Line, root: AnnualNode, i: number) => {
    const c = columns[i];
    const kind = line === LINES[0] || line === LINES[3] ? "income" : "expense";
    const notes = [
      line.average ? t("Amounts are monthly averages over {n} {months}.", { n: c.months, months: plural(c.months, ["month", "months"], ["месяц", "месяца", "месяцев"]) }) : "",
      c.kind === "fact" ? t("Real amounts only (fact), over all time up to now.") : c.current ? t("The current month counts Fact + Plan and later months the forecast.") : c.projected ? t("A forecast.") : "",
      t("Transfers are not included."),
    ].filter(Boolean).join(" ");
    setPie(pieFor(root, i, line.average ? c.months : 1, kind, `${t(line.label)} · ${t(c.label)}`, c.kind === "fact" ? t("all time up to now") : c.label, notes));
  };
  const cell = (line: Line, value: number, i: number, bold = false, root?: AnnualNode) => {
    const c = columns[i];
    const shown = line.average ? Math.round(value / c.months) : value;
    const clickable = root !== undefined && shown !== 0;
    return (
      <td
        key={c.key}
        title={line.average ? t("Over {n} {months}", { n: c.months, months: plural(c.months, ["month", "months"], ["месяц", "месяца", "месяцев"]) }) : undefined}
        style={{ ...td("right", shown, false, c.projected), ...shade(i), fontWeight: bold ? 600 : undefined }}
      >
        {clickable ? (
          <button
            type="button"
            data-annual-pie={`${line.label}|${c.key}`}
            title={t("Chart by category")}
            onClick={() => openPie(line, root, i)}
            style={{ all: "unset", cursor: "pointer", textDecoration: "underline dotted" }}
          >
            {fmt(shown)}
          </button>
        ) : (
          fmt(shown)
        )}
      </td>
    );
  };
  const arrow = (isOpen: boolean) => (
    <span aria-hidden style={{ display: "inline-block", width: 14, color: "var(--muted, #888)" }}>{isOpen ? "▾" : "▸"}</span>
  );
  const labelCell = (text: string, depth: number, toggleKey: string | null, isOpen: boolean) => {
    const style = { ...td("left", undefined, true), minWidth: LABEL_W, width: LABEL_W, maxWidth: LABEL_W, paddingLeft: 10 + depth * 16 };
    // Row titles are translated; category and subcategory names are the user's own data and stay as they are.
    const shown = depth === 0 || text === NO_SUBCATEGORY ? t(text) : text;
    return toggleKey ? (
      <td style={style} title={shown}>
        <button
          type="button"
          data-annual-toggle={toggleKey}
          aria-expanded={isOpen}
          onClick={() => flip(toggleKey)}
          style={{ all: "unset", cursor: "pointer", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
        >
          {arrow(isOpen)}
          {shown}
        </button>
      </td>
    ) : (
      <td style={style} title={shown}>
        <span style={{ display: "inline-block", width: depth > 0 ? 14 : 0 }} />
        {shown}
      </td>
    );
  };
  const renderLine = (line: Line, a: NonNullable<typeof annual>) => {
    const root = line.node(a);
    const lineOpen = opened.has(line.label);
    const out = [];
    if (line.saldo) {
      out.push(
        <tr key={line.label}>
          {labelCell(line.label, 0, null, false)}
          {columns.map((c, i) => cell(line, a.income.values[i] + a.expense.values[i], i))}
        </tr>
      );
      return out;
    }
    out.push(
      <tr key={line.label}>
        {labelCell(line.label, 0, root!.children.length > 0 ? line.label : null, lineOpen)}
        {columns.map((c, i) => cell(line, root!.values[i], i, false, root!))}
      </tr>
    );
    if (lineOpen) {
      for (const cat of root!.children) {
        const catKey = `${line.label}|${cat.name}`;
        const catOpen = opened.has(catKey);
        out.push(
          <tr key={catKey}>
            {labelCell(cat.name, 1, cat.children.length > 0 ? catKey : null, catOpen)}
            {columns.map((c, i) => cell(line, cat.values[i], i))}
          </tr>
        );
        if (catOpen) {
          for (const sub of cat.children) {
            out.push(
              <tr key={`${catKey}|${sub.name}`}>
                {labelCell(sub.name, 2, null, false)}
                {columns.map((c, i) => cell(line, sub.values[i], i))}
              </tr>
            );
          }
        }
      }
    }
    return out;
  };
  return (
    <section aria-label={t("Annual summary")} style={cardStyle}>
      <SectionTitle id={id} open={open} onToggle={toggle} style={{ marginTop: 0 }}>{t("Annual summary")}</SectionTitle>
      {open && (
        <>
          {error && <p style={{ color: "var(--err)" }}>{error}</p>}
          <div ref={scroller} style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={{ ...th("left", true), minWidth: LABEL_W, width: LABEL_W, maxWidth: LABEL_W }} />
                  {columns.map((c, i) => (
                    <th
                      key={c.key}
                      data-current-year={c.current ? "" : undefined}
                      title={c.kind === "fact" ? t("Everything real (fact) up to now, all time") : undefined}
                      style={{ ...th("right", false, c.projected), ...shade(i), ...(c.kind === "fact" ? { borderLeft: "1px solid var(--line)", borderRight: "1px solid var(--line)" } : {}) }}
                    >
                      {t(c.label)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>{annual && LINES.map((line) => <Fragment key={line.label}>{renderLine(line, annual)}</Fragment>)}</tbody>
            </table>
          </div>
          <AnnualPieDialog pie={pie} onClose={() => setPie(null)} />
        </>
      )}
    </section>
  );
}
