import { useEffect, useState } from "react";
import { Dialog } from "./Dialog";
import { PieBody, type Mode, type PieAmount } from "./CategoryPieDialog";
import { spentOf, type ForecastItem } from "./forecast";

export const NO_SUBCATEGORY = "No subcategory";
type Tx = { amount_cents: number; subcategory: string | null };

/**
 * Per subcategory of one category: what is real so far this month (signed, as the tables show it) and what is
 * expected for the whole month (the larger of real and forecast, the same rule as the category pie). The forecast
 * comes from the calculated forecast items; a transaction or item without a subcategory goes to "No subcategory".
 */
export function subcategoryAmounts(
  txs: Tx[],
  items: { amount_cents: number; subcategory?: string | null }[],
  kind: "expense" | "income"
): { fact: PieAmount[]; plan: PieAmount[] } {
  const real = new Map<string, number>();
  for (const t of txs) real.set(t.subcategory ?? NO_SUBCATEGORY, (real.get(t.subcategory ?? NO_SUBCATEGORY) ?? 0) + t.amount_cents);
  const forecast = new Map<string, number>();
  for (const i of items) forecast.set(i.subcategory ?? NO_SUBCATEGORY, (forecast.get(i.subcategory ?? NO_SUBCATEGORY) ?? 0) + Math.abs(i.amount_cents));
  const sign = kind === "expense" ? -1 : 1;
  const names = [...new Set([...real.keys(), ...forecast.keys()])].sort((a, b) => a.localeCompare(b));
  return {
    fact: names.map((label) => ({ label, cents: real.get(label) ?? 0 })),
    plan: names.map((label) => ({ label, cents: sign * Math.max(spentOf(real.get(label) ?? 0, kind), forecast.get(label) ?? 0) })),
  };
}

/** Per subcategory: real transactions plus forecast items, signed (as a month column shows them). */
export function subcategoryTotals(txs: Tx[], items: { amount_cents: number; subcategory?: string | null }[]): PieAmount[] {
  const total = new Map<string, number>();
  for (const x of [...txs, ...items.map((i) => ({ amount_cents: i.amount_cents, subcategory: i.subcategory ?? null }))]) {
    total.set(x.subcategory ?? NO_SUBCATEGORY, (total.get(x.subcategory ?? NO_SUBCATEGORY) ?? 0) + x.amount_cents);
  }
  return [...total].sort(([a], [b]) => a.localeCompare(b)).map(([label, cents]) => ({ label, cents }));
}

/** The pie of one category's subcategories for the current month. Opens on top of the category pie. */
export function SubcategoryPieDialog({
  category,
  onClose,
  kind,
  month,
  mode: startMode,
  items,
  adjusted,
  combined = false,
}: {
  /** The category clicked, or null when closed. */
  category: string | null;
  onClose: () => void;
  kind: "expense" | "income";
  month: string;
  /** What the category pie was showing: the subcategory pie starts on the same choice. */
  mode: Mode;
  items: ForecastItem[];
  adjusted: boolean;
  /** A month other than the current one: one set of amounts, real transactions plus any forecast in it. */
  combined?: boolean;
}) {
  return (
    <Dialog open={category !== null} onClose={onClose} title={category ? `${category} · subcategories` : ""} width={700}>
      {category !== null && <Body category={category} kind={kind} month={month} startMode={startMode} items={items} adjusted={adjusted} combined={combined} onClose={onClose} />}
    </Dialog>
  );
}

const MAX = 500; // the transactions list returns at most this many
function Body({
  category,
  kind,
  month,
  startMode,
  items,
  adjusted,
  combined,
  onClose,
}: {
  category: string;
  kind: "expense" | "income";
  month: string;
  startMode: Mode;
  items: ForecastItem[];
  adjusted: boolean;
  combined: boolean;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<Mode>(startMode);
  const [txs, setTxs] = useState<Tx[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const q = new URLSearchParams({ month, category, kind, limit: String(MAX) });
      const res = await fetch(`/api/transactions?${q}`).catch(() => null);
      if (cancelled) return;
      if (!res?.ok) return setError("Could not load the transactions.");
      setTxs((await res.json()) as Tx[]);
    })();
    return () => {
      cancelled = true;
    };
  }, [category, kind, month]);
  if (error) return <p role="alert" style={{ color: "var(--err)" }}>{error}</p>;
  if (txs === null) return <p>Loading…</p>;
  const mine = items.filter((i) => i.category === category);
  const { fact, plan } = subcategoryAmounts(txs, mine, kind);
  // Another month: what the table's cell shows is the real amount plus the forecast in it, added up per subcategory.
  const summed = combined ? subcategoryTotals(txs, mine) : null;
  const notes = [
    adjusted ? "You adjusted this category's forecast, but adjustments are not split by subcategory: the Fact + Plan amounts here use the calculated forecast, so they may not add up to the category's amount." : "",
    txs.length >= MAX ? `Only the newest ${MAX} transactions are counted.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <PieBody
      kind={kind}
      fact={summed ?? fact}
      plan={combined ? undefined : plan}
      mode={mode}
      onMode={setMode}
      entity="Subcategory"
      plural="Subcategories"
      note={notes}
      onClose={onClose}
    />
  );
}
