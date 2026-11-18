export type DuePayment = { day_of_month: number; last_payment_date: string | null };

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * True when the payment is due this month (today is on or after its day, with the day
 * capped to the month's length) and no payment is recorded in the current month.
 */
export function isUnpaidThisMonth(p: DuePayment, today: Date): boolean {
  const year = today.getFullYear();
  const month = today.getMonth(); // 0-based
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const dueDay = Math.min(p.day_of_month, daysInMonth);
  if (today.getDate() < dueDay) return false;
  const monthStart = `${year}-${pad(month + 1)}-01`;
  return p.last_payment_date === null || p.last_payment_date < monthStart;
}
