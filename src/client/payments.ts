export type DuePayment = { day_of_month: number; last_payment_date: string | null };

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Whether to highlight a payment as due.
 * - With a last payment date: due when today has reached its day of the month (day capped to the
 *   month's length) and the last payment is before this month, i.e. a tracked payment was missed.
 * - Without a last payment date: only on the due day itself. Once the day has passed, the row is
 *   no longer flagged, because there is no payment history to say it was missed.
 */
export function isDueNow(p: DuePayment, today: Date): boolean {
  const year = today.getFullYear();
  const month = today.getMonth(); // 0-based
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const dueDay = Math.min(p.day_of_month, daysInMonth);

  if (p.last_payment_date === null) return today.getDate() === dueDay;

  if (today.getDate() < dueDay) return false;
  return p.last_payment_date < `${year}-${pad(month + 1)}-01`;
}
