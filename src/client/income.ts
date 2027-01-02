import { todayIso } from "./period";
import { isTransfer } from "./transfer";
// Payments per month for each frequency (averaged over a year).
const PER_MONTH: Record<string, number> = {
  weekly: 52 / 12,
  biweekly: 26 / 12,
  semimonthly: 2,
  monthly: 1,
  quarterly: 1 / 3,
  semiannual: 1 / 6,
  yearly: 1 / 12,
  biennial: 1 / 24,
  triennial: 1 / 36,
};

/** Monthly equivalent of an amount in cents, rounded to a whole cent. Unknown frequencies count as 0. */
export function monthlyEquivalentCents(amountCents: number, frequency: string): number {
  return Math.round(amountCents * (PER_MONTH[frequency] ?? 0));
}

/**
 * Estimated monthly total in cents: the sum of the rounded per-row monthly amounts, so the
 * total always equals the sum of the numbers shown in the table.
 */
export function estimatedMonthlyTotalCents(sources: { amount_cents: number; frequency: string }[]): number {
  return sources.reduce((sum, s) => sum + monthlyEquivalentCents(s.amount_cents, s.frequency), 0);
}

/** The Earnings tab's "Estimated monthly total": income sources by their monthly equivalent, Transfers left out. */
export function estimatedMonthlyIncomeCents(sources: { amount_cents: number; frequency: string; category: string | null }[]): number {
  return estimatedMonthlyTotalCents(sources.filter((s) => !isTransfer(s.category)));
}
/**
 * The Spendings tab's "Total per month": recurring payments by their monthly equivalent. Left out: payments in the
 * Transfer category, payments that only start after the current month (one that starts later this month counts), and
 * payments that have ended (an end date before today; one that ends today still counts). `today` is YYYY-MM-DD.
 */
export function estimatedMonthlyExpensesCents(
  payments: { amount_cents: number; frequency: string; category: string | null; start_date?: string | null; end_date?: string | null }[],
  today: string = todayIso(new Date())
): number {
  const month = today.slice(0, 7);
  return payments.reduce((sum, p) => {
    if (isTransfer(p.category)) return sum;
    if (p.start_date != null && p.start_date.slice(0, 7) > month) return sum; // starts in a later month
    if (p.end_date != null && p.end_date < today) return sum; // has ended
    return sum + monthlyEquivalentCents(p.amount_cents, p.frequency);
  }, 0);
}
