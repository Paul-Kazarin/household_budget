import { monthlyEquivalentCents } from "./income";

export const UNCATEGORIZED = "Uncategorized";
export const PROJECTION_MONTHS = 60; // 5 years

export type ProjectedRow = {
  category: string;
  month: string; // YYYY-MM
  kind: "expense" | "income";
  total_cents: number;
};

type PaymentLike = { amount_cents: number; category: string | null };
type SourceLike = { amount_cents: number; frequency: string; category: string | null };

export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** The `count` months after the month of `today`, as YYYY-MM strings. */
export function futureMonths(today: Date, count = PROJECTION_MONTHS): string[] {
  const out: string[] = [];
  for (let i = 1; i <= count; i++) {
    out.push(monthKey(new Date(today.getFullYear(), today.getMonth() + i, 1)));
  }
  return out;
}

/**
 * Projects expenses (from monthly payments) and income (from income sources, converted to a
 * monthly equivalent) for the months after the current one. Months that already have real
 * transactions (`actualMonths`) are left out, so projections never double count.
 */
export function buildProjection(args: {
  payments: PaymentLike[];
  sources: SourceLike[];
  today: Date;
  actualMonths: Set<string>;
  count?: number;
}): { rows: ProjectedRow[]; months: string[] } {
  const months = futureMonths(args.today, args.count).filter((m) => !args.actualMonths.has(m));

  const expenseByCategory = new Map<string, number>();
  for (const p of args.payments) {
    const name = p.category ?? UNCATEGORIZED;
    expenseByCategory.set(name, (expenseByCategory.get(name) ?? 0) - p.amount_cents);
  }
  const incomeByCategory = new Map<string, number>();
  for (const s of args.sources) {
    const name = s.category ?? UNCATEGORIZED;
    incomeByCategory.set(name, (incomeByCategory.get(name) ?? 0) + monthlyEquivalentCents(s.amount_cents, s.frequency));
  }

  const rows: ProjectedRow[] = [];
  for (const month of months) {
    for (const [category, total] of expenseByCategory) rows.push({ category, month, kind: "expense", total_cents: total });
    for (const [category, total] of incomeByCategory) rows.push({ category, month, kind: "income", total_cents: total });
  }
  return { rows, months };
}
