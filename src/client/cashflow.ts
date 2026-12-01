export type CashRow = { month: string; total_cents: number };

/**
 * Cash at the end of each month. `months` must be sorted and include `currentMonth`.
 *
 * `startCents` is the total of the accounts' balances at the end of last month, which is the cash at the start of
 * the current month (the end of the month before it). From there:
 * - the current month adds its real transactions,
 * - each later month adds its rows (expenses are negative, so every row is simply added),
 * - earlier months are worked out backwards: the cash at the end of a month is the cash at the end
 *   of the month after it minus that later month's net.
 */
export function runningCash(
  months: string[],
  rows: CashRow[],
  startCents: number,
  currentMonth: string
): Map<string, number> {
  const net = new Map<string, number>();
  for (const r of rows) net.set(r.month, (net.get(r.month) ?? 0) + r.total_cents);

  const out = new Map<string, number>();
  let cash = startCents;
  for (const m of months) {
    if (m < currentMonth) continue;
    cash += net.get(m) ?? 0;
    out.set(m, cash);
  }

  // Earlier months, newest first: end of month M = end of the next month minus that next month's net.
  const past = months.filter((m) => m < currentMonth);
  let later = startCents; // cash at the end of the month before the current one
  for (let i = past.length - 1; i >= 0; i--) {
    out.set(past[i], later);
    later -= net.get(past[i]) ?? 0;
  }
  return new Map(months.map((m) => [m, out.get(m) ?? startCents]));
}
