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
