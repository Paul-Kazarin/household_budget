/**
 * The first day from which the total of some accounts stays above zero, starting from what they hold now and adding
 * the forecast items (payments negative, income positive) dated after today. All the items of one day are added
 * together before the total is looked at, so the order of payments within a day does not matter. A day that goes
 * above zero but is followed by a day at or below zero does not count: the date is where it gets above zero for good
 * (to the end of the items given). Null when it is already above zero (`start > 0`, nothing to wait for) or when it
 * does not end above zero within the items given.
 */
export function firstPositiveDate(start: number, items: { date: string; amount_cents: number }[], today: string): string | null {
  if (start > 0) return null;
  const perDay = new Map<string, number>();
  for (const i of items) if (i.date > today) perDay.set(i.date, (perDay.get(i.date) ?? 0) + i.amount_cents);
  let total = start;
  let since: string | null = null;
  for (const date of [...perDay.keys()].sort()) {
    total += perDay.get(date)!;
    if (total > 0) since ??= date;
    else since = null;
  }
  return since;
}
