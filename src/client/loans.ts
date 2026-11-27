export type Loan = {
  id: number;
  loan_type: string;
  lender: string;
  /** A free-text note; empty when there is none. */
  description: string;
  /** Annual interest rate in hundredths of a percent: 6.25% is 625. */
  interest_rate_bp: number;
  initial_amount_cents: number;
  current_balance_cents: number;
  /** What is paid on the loan each month, in cents; 0 when not entered. */
  monthly_payment_cents: number;
  start_date: string; // YYYY-MM-DD
  end_date: string | null; // YYYY-MM-DD; none for a loan without a planned end
};

/** How much of the loan has been paid off, in cents: initial amount minus what is still owed. */
export const paidOffCents = (l: Pick<Loan, "initial_amount_cents" | "current_balance_cents">) =>
  l.initial_amount_cents - l.current_balance_cents;

/** Paid off as a percentage of the initial amount, for example 25 for a quarter. 0 when there is no initial amount. */
export const paidOffPercent = (l: Pick<Loan, "initial_amount_cents" | "current_balance_cents">) =>
  l.initial_amount_cents > 0 ? (paidOffCents(l) / l.initial_amount_cents) * 100 : 0;

/** "6.25" -> 625. Null when the text is empty, not a number, or outside 0 to 100. */
export function rateToBp(text: string): number | null {
  if (text.trim() === "") return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n < 0 || n > 100) return null;
  return Math.round(n * 100);
}
/** 625 -> "6.25" */
export const bpToText = (bp: number) => (bp / 100).toFixed(2);

export type LoanTotals = {
  initial_amount_cents: number;
  current_balance_cents: number;
  monthly_payment_cents: number;
  paid_off_cents: number;
  paid_off_percent: number;
  /** Interest rate averaged over the loans, weighted by what is still owed; null when nothing is owed. */
  weighted_rate_bp: number | null;
};

/** The calculated total row. The percentage is of the combined initial amount, not an average of the loans' percentages. */
export function loanTotals(loans: Loan[]): LoanTotals {
  const initial = loans.reduce((sum, l) => sum + l.initial_amount_cents, 0);
  const current = loans.reduce((sum, l) => sum + l.current_balance_cents, 0);
  const monthly = loans.reduce((sum, l) => sum + l.monthly_payment_cents, 0);
  const owedWeighted = loans.reduce((sum, l) => sum + l.interest_rate_bp * l.current_balance_cents, 0);
  return {
    initial_amount_cents: initial,
    current_balance_cents: current,
    monthly_payment_cents: monthly,
    paid_off_cents: initial - current,
    paid_off_percent: initial > 0 ? ((initial - current) / initial) * 100 : 0,
    weighted_rate_bp: current > 0 ? Math.round(owedWeighted / current) : null,
  };
}
