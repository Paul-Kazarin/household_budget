import { useState } from "react";
import { Dialog } from "./Dialog";
import type { ForecastItem } from "./forecast";
import { buildPie, percent, slicePath } from "./pie";
import { SubcategoryPieDialog } from "./SubcategoryPieDialog";
import { fmt } from "./tableStyles";
import { t } from "./i18n";
/** One category's amount in cents as the table shows it (expenses negative). */
export type PieAmount = { label: string; cents: number };
export type Mode = "fact" | "plan";
const CX = 130;
const CY = 130;
const R = 120;
/**
 * Pie chart of the current month by category, for the Expenses or the Income table. It can show what is real so far
 * ("Fact") or what is expected for the whole month ("Fact + Plan", the same amounts as the row of that name). The
 * size of each slice is the size of the amount, so expenses (negative) and income (positive) both fill the pie.
 * Clicking a category (its slice or its row in the list) opens the same kind of pie for its subcategories.
 */
export function CategoryPieDialog({
  open,
  onClose,
  title,
  kind,
  fact,
  plan,
  month,
  items,
  isAdjusted,
  note,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  kind: "expense" | "income";
  /** Real amount per category so far this month. */
  fact: PieAmount[];
  /**
   * Expected amount per category for the whole month: the larger of real and forecast. Only the current month has
   * one; for every other month `fact` already is the month's amount (real, plus the forecast in a future month)
   * and there is no Show choice.
   */
  plan?: PieAmount[];
  /** Said under the chart (for example that a future month is a forecast). */
  note?: string;
  /** The month shown (YYYY-MM) and its forecast items, for the subcategory pie opened by clicking a category. */
  month: string;
  items: ForecastItem[];
  /** Whether the user adjusted this category's forecast (the subcategory split then uses the calculated one). */
  isAdjusted: (category: string) => boolean;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} width={760}>
      {open && <Body kind={kind} fact={fact} plan={plan} month={month} items={items} isAdjusted={isAdjusted} note={note} onClose={onClose} />}
    </Dialog>
  );
}
// Rendered only while the dialog is open, so it always starts on "Fact".
function Body({
  kind,
  fact,
  plan,
  month,
  items,
  isAdjusted,
  note,
  onClose,
}: {
  kind: "expense" | "income";
  fact: PieAmount[];
  plan?: PieAmount[];
  note?: string;
  month: string;
  items: ForecastItem[];
  isAdjusted: (category: string) => boolean;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<Mode>("fact");
  const [category, setCategory] = useState<string | null>(null);
  return (
    <>
      <PieBody
        kind={kind}
        fact={fact}
        plan={plan}
        mode={mode}
        onMode={setMode}
        entity="Category"
        plural="Categories"
        onSelect={setCategory}
        note={`${t("Click a category to see its subcategories.")}${note ? ` ${note}` : ""}`}
        onClose={onClose}
      />
      <SubcategoryPieDialog
        category={category}
        onClose={() => setCategory(null)}
        kind={kind}
        month={month}
        mode={mode}
        combined={plan === undefined}
        items={items}
        adjusted={category !== null && isAdjusted(category)}
      />
    </>
  );
}
/** The chart, its list and the Show choice. Shared by the category pie and the subcategory pie. */
export function PieBody({
  kind,
  fact,
  plan,
  mode,
  onMode,
  entity,
  plural,
  onSelect,
  note,
  period = "this month",
  onClose,
}: {
  kind: "expense" | "income";
  fact: PieAmount[];
  /** What the amounts cover, in the sentences ("this month", "2026"). */
  period?: string;
  /** Without it there is only one set of amounts and no Show choice. */
  plan?: PieAmount[];
  mode: Mode;
  onMode: (m: Mode) => void;
  /** "Category" or "Subcategory", and its plural, for the headings and notes. */
  entity: string;
  plural: string;
  /** Called with a label when its list row or its own slice is clicked. */
  onSelect?: (label: string) => void;
  note?: string;
  onClose: () => void;
}) {
  const source = mode === "plan" && plan ? plan : fact;
  const sign = kind === "expense" ? -1 : 1;
  const pie = buildPie(source.map((a) => ({ label: a.label, value: Math.max(0, kind === "expense" ? -a.cents : a.cents) })));
  const noun = kind === "expense" ? t("expenses") : t("income");
  const shown = (value: number) => fmt(sign * value);
  const amountColor = kind === "expense" ? "var(--neg)" : undefined;
  const clickProps = (label: string) => (onSelect ? { onClick: () => onSelect(label), style: { cursor: "pointer" } } : {});
  return (
    <>
      {plan && (
        <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, fontSize: 14 }}>
          <strong>{t("Show")}</strong>
          <select aria-label={t("Pie amounts")} value={mode} onChange={(e) => onMode(e.target.value as Mode)}>
            <option value="fact">{t("Fact: what is real so far")}</option>
            <option value="plan">{t("Fact + Plan: what is expected for the month")}</option>
          </select>
        </label>
      )}
      {pie.total === 0 ? (
        <p data-empty>
          {!plan
            ? t("No {noun} {period}.", { noun, period: period === "this month" ? t("in this month") : t("in {period}", { period }) })
            : mode === "fact"
              ? t("No real {noun} yet this month. Choose \"Fact + Plan\" to see what is expected.", { noun })
              : t("Nothing expected for this month yet.")}
        </p>
      ) : (
        <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
          <svg
            viewBox={`0 0 ${CX * 2} ${CY * 2}`}
            width={260}
            height={260}
            role="img"
            aria-label={t("{noun} by {entity}, total {total}", { noun, entity: t(entity).toLowerCase(), total: shown(pie.total) })}
            style={{ flex: "0 0 auto" }}
          >
            {pie.slices.map((s) => {
              const d = slicePath(CX, CY, R, s.start, s.end);
              const own = onSelect && s.members.length === 0;
              const tip = `${s.label}: ${shown(s.value)} (${percent(s.share)})${own ? ". " + t("Click to open.") : ""}`;
              // The grey "smaller" slice stands for several; its members are chosen in the list.
              const props = s.members.length === 0 ? clickProps(s.label) : {};
              return d === null ? (
                <circle key={s.label} data-slice={s.label} cx={CX} cy={CY} r={R} fill={s.color} stroke="var(--card)" strokeWidth={1.5} {...props}>
                  <title>{tip}</title>
                </circle>
              ) : (
                <path key={s.label} data-slice={s.label} d={d} fill={s.color} stroke="var(--card)" strokeWidth={1.5} {...props}>
                  <title>{tip}</title>
                </path>
              );
            })}
          </svg>
          <div style={{ flex: "1 1 280px", minWidth: 260, maxHeight: 300, overflow: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead>
                <tr style={{ textAlign: "left", position: "sticky", top: 0, background: "var(--card)" }}>
                  <th style={{ padding: "3px 6px 3px 0" }}>{t(entity)}</th>
                  <th style={{ textAlign: "right", padding: "3px 8px" }}>{t("Amount")}</th>
                  <th style={{ textAlign: "right", padding: "3px 0 3px 8px" }}>{t("Share")}</th>
                </tr>
              </thead>
              <tbody>
                {pie.legend.map((l) => (
                  <tr
                    key={l.label}
                    data-legend={l.label}
                    tabIndex={onSelect ? 0 : undefined}
                    title={onSelect ? t("Click to open") : undefined}
                    onKeyDown={onSelect ? (e) => e.key === "Enter" && onSelect(l.label) : undefined}
                    {...clickProps(l.label)}
                  >
                    <td style={{ padding: "3px 6px 3px 0" }}>
                      <span
                        style={{ display: "inline-block", width: 12, height: 12, background: l.color, borderRadius: 2, marginRight: 8, verticalAlign: "-1px" }}
                      />
                      {l.label}
                    </td>
                    <td style={{ textAlign: "right", padding: "3px 8px", whiteSpace: "nowrap", color: amountColor }}>{shown(l.value)}</td>
                    <td style={{ textAlign: "right", padding: "3px 0 3px 8px", whiteSpace: "nowrap" }}>{percent(l.share)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ fontWeight: "bold" }}>
                  <td style={{ padding: "4px 6px 3px 0", borderTop: "2px solid var(--text2)" }}>{t("Total")}</td>
                  <td data-total style={{ textAlign: "right", padding: "4px 8px 3px", borderTop: "2px solid var(--text2)", whiteSpace: "nowrap", color: amountColor }}>
                    {shown(pie.total)}
                  </td>
                  <td style={{ borderTop: "2px solid var(--text2)" }} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
      <p style={{ fontSize: 13, color: "var(--muted)", margin: "10px 0 0" }}>
        {t("Each slice is the size of a {entity}'s {noun} amount {period} ({sign}). Transfers are not included.", { entity: t(entity).toLowerCase(), noun, period: period === "this month" ? t("this month") : t("in {period}", { period }), sign: kind === "expense" ? t("expenses are negative in the tables") : t("income is positive") })}
        {pie.slices.some((s) => s.members.length > 0) && ` ${t("{plural} under 2% of the total are added up in the grey slice; the list shows all of them.", { plural: t(plural) })}`}
        {" "}{t("Hover a slice for its amount.")}{note ? ` ${note}` : ""}
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <button onClick={onClose}>{t("Close")}</button>
      </div>
    </>
  );
}
