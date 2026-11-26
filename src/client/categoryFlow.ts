import { firstDayOf, keyOf, keysBetween, lastDayOf, prevKey, type Unit } from "./period";

/** Most periods the Details chart can go back. */
export const MAX_PAST_PERIODS = 120;
export const DEFAULT_PAST_PERIODS = 12;

export type FlowRow = { period: string; total_cents: number };

/**
 * The periods shown: the current one and the `count - 1` before it (oldest first), and the date range to
 * ask the server for. Months are asked for per month, weeks and days per day (weeks are added up here).
 */
export function flowWindow(currentKey: string, unit: Unit, count: number) {
  let start = currentKey;
  for (let i = 1; i < count; i++) start = prevKey(start, unit);
  return {
    keys: keysBetween(start, currentKey, unit),
    from: firstDayOf(start, unit),
    to: lastDayOf(currentKey, unit),
    period: unit === "month" ? ("month" as const) : ("day" as const),
  };
}

/** Net amount per period key; periods without transactions are 0. */
export function flowSeries(rows: FlowRow[], keys: string[], unit: Unit): { key: string; value: number }[] {
  const totals = new Map<string, number>();
  for (const r of rows) {
    const key = unit === "month" ? r.period : keyOf(r.period, unit);
    totals.set(key, (totals.get(key) ?? 0) + r.total_cents);
  }
  return keys.map((key) => ({ key, value: totals.get(key) ?? 0 }));
}
