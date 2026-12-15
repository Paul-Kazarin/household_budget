import type { ForecastItem, ForecastRow } from "./forecast";
import { isTransfer } from "./transfer";

export type AnnualYear = {
  year: number;
  income: number; // cents
  expense: number; // cents, negative
  months: number; // months the year covers (fewer than 12 in the first year, which starts at the first transaction)
  current: boolean;
  projected: boolean;
};

/** Months of the year from `firstMonth` (1-12) on. */
const monthsFrom = (firstMonth: number) => 13 - firstMonth;

/**
 * One column per year: from the first year with a transaction to `lastYear`. A month's amount is the real total for
 * past months, the current month's Fact + Plan (`current`), and for later months the real amounts already dated there
 * plus the forecast. Transfers are left out (as in the Expenses and Income tables).
 */
export function buildAnnual(args: {
  realRows: ForecastRow[]; // real totals per month and category
  forecastItems: ForecastItem[]; // expected payments and paydays after the current month
  currentMonth: string; // YYYY-MM
  current: { income: number; expense: number }; // the current month's Fact + Plan
  lastYear: number;
}): AnnualYear[] {
  const income = new Map<number, number>();
  const expense = new Map<number, number>();
  const add = (map: Map<number, number>, month: string, cents: number) => {
    const y = Number(month.slice(0, 4));
    map.set(y, (map.get(y) ?? 0) + cents);
  };
  let first = args.currentMonth;
  for (const r of args.realRows) {
    const month = r.month.slice(0, 7);
    if (isTransfer(r.category) || month === args.currentMonth) continue;
    if (month < first) first = month;
    add(r.kind === "income" ? income : expense, month, r.total_cents);
  }
  for (const i of args.forecastItems) {
    const month = i.date.slice(0, 7);
    if (isTransfer(i.category) || month <= args.currentMonth) continue;
    add(i.kind === "income" ? income : expense, month, i.amount_cents);
  }
  add(income, args.currentMonth, args.current.income);
  add(expense, args.currentMonth, args.current.expense);
  const firstYear = Number(first.slice(0, 4));
  const currentYear = Number(args.currentMonth.slice(0, 4));
  const years: AnnualYear[] = [];
  for (let year = firstYear; year <= args.lastYear; year++) {
    years.push({
      year,
      income: income.get(year) ?? 0,
      expense: expense.get(year) ?? 0,
      months: year === firstYear ? monthsFrom(Number(first.slice(5, 7))) : 12,
      current: year === currentYear,
      projected: year > currentYear,
    });
  }
  return years;
}
