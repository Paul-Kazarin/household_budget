import { useState } from "react";
import { Dialog } from "./Dialog";
import { buildPie, percent, slicePath } from "./pie";
import { fmt } from "./tableStyles";

/** One category's amount in cents as the table shows it (expenses negative). */
export type PieAmount = { label: string; cents: number };

type Mode = "fact" | "plan";

const CX = 130;
const CY = 130;
const R = 120;

/**
 * Pie chart of the current month by category, for the Expenses or the Income table. It can show what is real so far
 * ("Fact") or what is expected for the whole month ("Fact + Plan", the same amounts as the row of that name). The
 * size of each slice is the size of the amount, so expenses (negative) and income (positive) both fill the pie.
 */
export function CategoryPieDialog({
  open,
  onClose,
  title,
  kind,
  fact,
  plan,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  kind: "expense" | "income";
  /** Real amount per category so far this month. */
  fact: PieAmount[];
  /** Expected amount per category for the whole month: the larger of real and forecast. */
  plan: PieAmount[];
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} width={760}>
      {open && <Body kind={kind} fact={fact} plan={plan} onClose={onClose} />}
    </Dialog>
  );
}

// Rendered only while the dialog is open, so it always starts on "Fact".
function Body({ kind, fact, plan, onClose }: { kind: "expense" | "income"; fact: PieAmount[]; plan: PieAmount[]; onClose: () => void }) {
  const [mode, setMode] = useState<Mode>("fact");
  const source = mode === "fact" ? fact : plan;
  const sign = kind === "expense" ? -1 : 1;
  const pie = buildPie(source.map((a) => ({ label: a.label, value: Math.max(0, kind === "expense" ? -a.cents : a.cents) })));
  const noun = kind === "expense" ? "expenses" : "income";
  const shown = (value: number) => fmt(sign * value);
  const amountColor = kind === "expense" ? "#b00020" : undefined;

  return (
    <>
      <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, fontSize: 14 }}>
        <strong>Show</strong>
        <select aria-label="Pie amounts" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
          <option value="fact">Fact: what is real so far</option>
          <option value="plan">Fact + Plan: what is expected for the month</option>
        </select>
      </label>
      {pie.total === 0 ? (
        <p data-empty>
          {mode === "fact"
            ? `No real ${noun} yet this month. Choose "Fact + Plan" to see what is expected.`
            : `Nothing expected for this month yet.`}
        </p>
      ) : (
        <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
          <svg
            viewBox={`0 0 ${CX * 2} ${CY * 2}`}
            width={260}
            height={260}
            role="img"
            aria-label={`${noun} by category, total ${shown(pie.total)}`}
            style={{ flex: "0 0 auto" }}
          >
            {pie.slices.map((s) => {
              const d = slicePath(CX, CY, R, s.start, s.end);
              const tip = `${s.label}: ${shown(s.value)} (${percent(s.share)})`;
              return d === null ? (
                <circle key={s.label} data-slice={s.label} cx={CX} cy={CY} r={R} fill={s.color} stroke="#fff" strokeWidth={1.5}>
                  <title>{tip}</title>
                </circle>
              ) : (
                <path key={s.label} data-slice={s.label} d={d} fill={s.color} stroke="#fff" strokeWidth={1.5}>
                  <title>{tip}</title>
                </path>
              );
            })}
          </svg>
          <div style={{ flex: "1 1 280px", minWidth: 260, maxHeight: 300, overflow: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead>
                <tr style={{ textAlign: "left", position: "sticky", top: 0, background: "white" }}>
                  <th style={{ padding: "3px 6px 3px 0" }}>Category</th>
                  <th style={{ textAlign: "right", padding: "3px 8px" }}>Amount</th>
                  <th style={{ textAlign: "right", padding: "3px 0 3px 8px" }}>Share</th>
                </tr>
              </thead>
              <tbody>
                {pie.legend.map((l) => (
                  <tr key={l.label} data-legend={l.label}>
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
                  <td style={{ padding: "4px 6px 3px 0", borderTop: "2px solid #333" }}>Total</td>
                  <td data-total style={{ textAlign: "right", padding: "4px 8px 3px", borderTop: "2px solid #333", whiteSpace: "nowrap", color: amountColor }}>
                    {shown(pie.total)}
                  </td>
                  <td style={{ borderTop: "2px solid #333" }} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
      <p style={{ fontSize: 13, color: "#555", margin: "10px 0 0" }}>
        Each slice is the size of a category's {noun} amount this month ({kind === "expense" ? "expenses are negative in the tables" : "income is positive"}). Transfers are not included.
        {pie.slices.some((s) => s.members.length > 0) && " Categories under 2% of the total are added up in the grey slice; the list shows all of them."}
        {" "}Hover a slice for its amount.
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <button onClick={onClose}>Close</button>
      </div>
    </>
  );
}
