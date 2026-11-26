import { paymentDates } from "./forecast";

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
