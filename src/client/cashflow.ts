export type CashRow = { month: string; total_cents: number };

/**
 * Running cash by month. `months` must be sorted. Cash after a month is the cash before it plus
 * that month's income and minus its expenses (expenses are stored as negative amounts, so every
 * row is simply added). For the current and past months the rows are real transactions, so the
 * value is the real balance across all accounts. Future months continue from it with the forecast
 * and any real transactions already dated there.
 */
export function runningCash(months: string[], rows: CashRow[]): Map<string, number> {
  const net = new Map<string, number>();
  for (const r of rows) net.set(r.month, (net.get(r.month) ?? 0) + r.total_cents);
  const out = new Map<string, number>();
  let cash = 0;
  for (const m of months) {
    cash += net.get(m) ?? 0;
    out.set(m, cash);
  }
  return out;
}
