import { useState } from "react";
import { Dialog } from "./Dialog";
import { PieBody, type Mode } from "./CategoryPieDialog";
import { NO_SUBCATEGORY, type AnnualNode } from "./annual";
import { t } from "./i18n";

export type AnnualPie = {
  title: string;
  kind: "expense" | "income";
  /** The categories of the clicked cell, each with its subcategories; `values` already hold the cell's column. */
  categories: { name: string; cents: number; subs: { name: string; cents: number }[] }[];
  /** Where the amounts are from, for the note under the chart ("2026", "all time up to now"). */
  period: string;
  note: string;
};

/** Builds what the pie shows for one column of a table line: the amount of every category and subcategory. */
export function pieFor(root: AnnualNode, col: number, divisor: number, kind: "expense" | "income", title: string, period: string, note: string): AnnualPie {
  const cents = (v: number) => (divisor === 1 ? v : Math.round(v / divisor));
  return {
    title,
    kind,
    period,
    note,
    categories: root.children
      .map((c) => ({ name: c.name, cents: cents(c.values[col]), subs: c.children.map((s) => ({ name: s.name, cents: cents(s.values[col]) })) }))
      .filter((c) => c.cents !== 0),
  };
}

/**
 * The same pie as the Chart button above the months of the Expenses and Income tables, for one cell of the Annual
 * summary: by category, and a click on a category opens its subcategories on top.
 */
export function AnnualPieDialog({ pie, onClose }: { pie: AnnualPie | null; onClose: () => void }) {
  return (
    <Dialog open={pie !== null} onClose={onClose} title={pie?.title ?? ""} width={760}>
      {pie && <Body pie={pie} onClose={onClose} />}
    </Dialog>
  );
}

function Body({ pie, onClose }: { pie: AnnualPie; onClose: () => void }) {
  const [category, setCategory] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("fact"); // there is only one set of amounts, so no Show choice
  const chosen = pie.categories.find((c) => c.name === category) ?? null;
  const subs = chosen ? (chosen.subs.length > 0 ? chosen.subs : [{ name: NO_SUBCATEGORY, cents: chosen.cents }]) : [];
  return (
    <>
      <PieBody
        kind={pie.kind}
        fact={pie.categories.map((c) => ({ label: c.name, cents: c.cents }))}
        mode={mode}
        onMode={setMode}
        entity="Category"
        plural="Categories"
        period={pie.period}
        onSelect={setCategory}
        note={`${t("Click a category to see its subcategories.")} ${pie.note}`}
        onClose={onClose}
      />
      <Dialog open={chosen !== null} onClose={() => setCategory(null)} title={chosen ? `${chosen.name} · ${t("subcategories")}` : ""} width={700}>
        {chosen && (
          <PieBody
            kind={pie.kind}
            fact={subs.map((s) => ({ label: s.name === NO_SUBCATEGORY ? t(NO_SUBCATEGORY) : s.name, cents: s.cents }))}
            mode={mode}
            onMode={setMode}
            entity="Subcategory"
            plural="Subcategories"
            period={pie.period}
            note={pie.note}
            onClose={() => setCategory(null)}
          />
        )}
      </Dialog>
    </>
  );
}
