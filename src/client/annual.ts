import { forecastLeft, type ForecastItem, type ForecastRow } from "./forecast";
import { isTransfer } from "./transfer";

/** A real monthly total, per category and (when asked for) subcategory. */
export type RealRow = ForecastRow & { subcategory?: string | null };

export type AnnualColumn = {
  key: string;
  label: string;
  months: number; // months the column covers (the first year starts at the first transaction)
  kind: "year" | "fact";
  current: boolean;
  projected: boolean;
};

/** One line of a table: a total, a category or a subcategory, with a value (cents) for each column. */
export type AnnualNode = { name: string; values: number[]; children: AnnualNode[] };

export type Annual = { columns: AnnualColumn[]; income: AnnualNode; expense: AnnualNode };

export const NO_SUBCATEGORY = "No subcategory";
const SEP = "\u0000";

/**
 * Columns: one per year from the first year with a transaction to `lastYear`, plus "Total fact" right after the
 * current year (everything real up to now, over all time). A year's amount for a month is the real total for past
 * months, the current month's Fact + Plan (`currentByCategory`), and for later months the real amounts already dated
 * there plus the forecast. Transfers are left out (as in the Expenses and Income tables).
 *
 * Every amount is kept per category and subcategory, so each total can be opened up. In the current month the
 * subcategories are real + what is still expected from the unadjusted forecast; "No subcategory" takes the rest, so
 * the subcategories always add up to the category (which is the figure the Expenses and Income tables show).
 */
export function buildAnnual(args: {
  realRows: RealRow[];
  forecastItems: ForecastItem[]; // expected payments and paydays after the current month
  currentItems: ForecastItem[]; // the whole current month's calculated forecast
  currentMonth: string; // YYYY-MM
  currentByCategory: { income: Map<string, number>; expense: Map<string, number> }; // Fact + Plan per category
  lastYear: number;
}): Annual {
  const { currentMonth } = args;
  let first = currentMonth;
  for (const r of args.realRows) {
    const m = r.month.slice(0, 7);
    if (!isTransfer(r.category) && m < first) first = m;
  }
  const firstYear = Number(first.slice(0, 4));
  const currentYear = Number(currentMonth.slice(0, 4));
  const columns: AnnualColumn[] = [];
  for (let year = firstYear; year <= args.lastYear; year++) {
    columns.push({
      key: String(year),
      label: String(year),
      months: year === firstYear ? 13 - Number(first.slice(5, 7)) : 12,
      kind: "year",
      current: year === currentYear,
      projected: year > currentYear,
    });
    if (year === currentYear) {
      const months = (currentYear - firstYear) * 12 + Number(currentMonth.slice(5, 7)) - Number(first.slice(5, 7)) + 1;
      columns.push({ key: "fact", label: "Total fact", months: Math.max(1, months), kind: "fact", current: false, projected: false });
    }
  }
  const at = (key: string) => columns.findIndex((c) => c.key === key);
  const leaves = new Map<string, number[]>();
  const add = (kind: "income" | "expense", category: string, sub: string | null | undefined, col: number, cents: number) => {
    if (col < 0 || cents === 0) return;
    const key = [kind, category, sub ?? ""].join(SEP);
    const v = leaves.get(key) ?? columns.map(() => 0);
    v[col] += cents;
    leaves.set(key, v);
  };
  const factCol = at("fact");
  for (const r of args.realRows) {
    const m = r.month.slice(0, 7);
    if (isTransfer(r.category)) continue;
    if (m <= currentMonth) add(r.kind, r.category, r.subcategory, factCol, r.total_cents);
    if (m !== currentMonth) add(r.kind, r.category, r.subcategory, at(m.slice(0, 4)), r.total_cents);
  }
  for (const i of args.forecastItems) {
    const m = i.date.slice(0, 7);
    if (isTransfer(i.category) || m <= currentMonth) continue;
    add(i.kind, i.category, i.subcategory, at(m.slice(0, 4)), i.amount_cents);
  }
  // The current month, per category.
  const curCol = at(String(currentYear));
  for (const kind of ["income", "expense"] as const) {
    for (const [category, total] of args.currentByCategory[kind]) {
      if (isTransfer(category)) continue;
      const real = new Map<string, number>();
      for (const r of args.realRows) {
        if (r.kind === kind && r.category === category && r.month.slice(0, 7) === currentMonth && r.subcategory)
          real.set(r.subcategory, (real.get(r.subcategory) ?? 0) + r.total_cents);
      }
      const planned = new Map<string, number>();
      for (const i of args.currentItems) {
        if (i.kind === kind && i.category === category && i.subcategory)
          planned.set(i.subcategory, (planned.get(i.subcategory) ?? 0) + i.amount_cents);
      }
      let named = 0;
      for (const sub of new Set([...real.keys(), ...planned.keys()])) {
        const r = real.get(sub) ?? 0;
        const left = Math.max(0, forecastLeft(planned.get(sub) ?? 0, r, kind));
        const value = r + (kind === "expense" ? -left : left);
        named += value;
        add(kind, category, sub, curCol, value);
      }
      add(kind, category, null, curCol, total - named);
    }
  }
  const sum = (a: number[], b: number[]) => a.map((x, i) => x + b[i]);
  const zero = () => columns.map(() => 0);
  const tree = (kind: "income" | "expense"): AnnualNode => {
    const cats = new Map<string, { values: number[]; subs: Map<string, number[]> }>();
    for (const [key, values] of leaves) {
      const [k, category, sub] = key.split(SEP);
      if (k !== kind) continue;
      const c = cats.get(category) ?? { values: zero(), subs: new Map() };
      c.values = sum(c.values, values);
      c.subs.set(sub, values);
      cats.set(category, c);
    }
    const size = (v: number[]) => v.reduce((s, x) => s + Math.abs(x), 0);
    const children: AnnualNode[] = [...cats]
      .filter(([, c]) => size(c.values) > 0)
      .map(([name, c]) => {
        const named = [...c.subs].filter(([s]) => s !== "");
        return {
          name,
          values: c.values,
          // only a category that has real subcategories can be opened up
          children: named.length === 0
            ? []
            : [...c.subs]
                .map(([s, v]) => ({ name: s === "" ? NO_SUBCATEGORY : s, values: v, children: [] }))
                .filter((n) => size(n.values) > 0)
                .sort((a, b) => size(b.values) - size(a.values) || a.name.localeCompare(b.name)),
        };
      })
      .sort((a, b) => size(b.values) - size(a.values) || a.name.localeCompare(b.name));
    return { name: kind, values: children.reduce((s, c) => sum(s, c.values), zero()), children };
  };
  return { columns, income: tree("income"), expense: tree("expense") };
}
