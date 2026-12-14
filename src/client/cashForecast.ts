/**
 * The first day the total of some accounts is above zero, starting from what they hold now and adding the forecast
 * items (payments negative, income positive) dated after today. All the items of one day are added together before
 * the total is looked at, so the order of payments within a day does not matter. Null when it is already above zero
 * (`start > 0`, nothing to wait for) or when it does not get there within the items given.
 */
export function firstPositiveDate(start: number, items: { date: string; amount_cents: number }[], today: string): string | null {
  if (start > 0) return null;
  const perDay = new Map<string, number>();
  for (const i of items) if (i.date > today) perDay.set(i.date, (perDay.get(i.date) ?? 0) + i.amount_cents);
  let total = start;
  for (const date of [...perDay.keys()].sort()) {
    total += perDay.get(date)!;
    if (total > 0) return date;
  }
  return null;
}
