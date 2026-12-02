import { paymentDates } from "./forecast";
import { addDays, todayIso } from "./period";

export type Timing = "ahead" | "behind" | "none";

/**
 * Where a payment stands this month, for the row colour. Looks at the dates the payment falls on in the month
 * of `today` (its schedule from the start date, up to the end date):
 * - "ahead": at least one of them is today or later;
 * - "behind": all of them have already passed;
 * - "none": it does not fall in this month at all (not started yet, ended, or a quarterly or yearly payment
 *   in another month).
 */
export function paymentTiming(
  p: { frequency: string; start_date: string | null; end_date: string | null },
  today: Date
): Timing {
  const pad = (n: number) => String(n).padStart(2, "0");
  const y = today.getFullYear();
  const m = today.getMonth();
  const first = `${y}-${pad(m + 1)}-01`;
  const last = `${y}-${pad(m + 1)}-${pad(new Date(y, m + 1, 0).getDate())}`;
  const todayIso = `${y}-${pad(m + 1)}-${pad(today.getDate())}`;
  const dates = paymentDates(p as Parameters<typeof paymentDates>[0], first, last);
  if (dates.length === 0) return "none";
  return dates.some((d) => d >= todayIso) ? "ahead" : "behind";
}

/**
 * The rows in the order the tables show them: soonest next payment date first, rows without one (ended, or no start
 * date) last. Ties keep the order they came in (the server sends them by start date, then id).
 */
export function sortByNextPayment<T extends { frequency: string; start_date: string | null }>(
  rows: T[],
  today: Date
): T[] {
  const keyed = rows.map((r, i) => ({ r, i, next: nextPaymentDate({ end_date: null, ...r }, today) }));
  keyed.sort((a, b) => (a.next === b.next ? a.i - b.i : a.next === null ? 1 : b.next === null ? -1 : a.next < b.next ? -1 : 1));
  return keyed.map((k) => k.r);
}
export const AHEAD_BG = "var(--ahead)"; // pink: a payment (or payday) this month is today or still to come
export const BEHIND_BG = "var(--behind)"; // green: this month's payments (or paydays) have all passed
export const timingBg = (t: Timing) => (t === "ahead" ? AHEAD_BG : t === "behind" ? BEHIND_BG : undefined);
/** The longest gap between two payments is 3 years (every 3 years), so a window this long always holds the next one. */
const LOOKAHEAD_DAYS = 3 * 366 + 5;

/**
 * The date of the next payment: the first one dated today or later (a payment due today counts as next), or null
 * when there is none: the payment has ended (its end date is before its next date) or has no start date. A payment
 * that has not started yet gives its start date.
 */
export function nextPaymentDate(
  p: { frequency: string; start_date: string | null; end_date: string | null },
  today: Date
): string | null {
  if (!p.start_date) return null;
  const from = todayIso(today);
  if (p.start_date >= from) return p.end_date && p.end_date < p.start_date ? null : p.start_date;
  const [first] = paymentDates(p as Parameters<typeof paymentDates>[0], from, addDays(from, LOOKAHEAD_DAYS));
  return first ?? null;
}
