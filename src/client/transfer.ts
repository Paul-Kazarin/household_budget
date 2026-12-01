/** Moving money between your own accounts is not spending: the Expenses table leaves this category out. */
export const isTransfer = (category: string | null | undefined) =>
  (category ?? "").trim().toLowerCase() === "transfer";
/** Positive amounts in these categories are income. In every other category they are refunds, which reduce that category's expenses. */
const INCOME_CATEGORIES = ["salary", "rewards", "transfer"];
/**
 * Which table a transaction is counted in. A negative amount is always an expense. A positive one is income only
 * in Salary and Rewards (Transfer is kept apart: it is left out of both tables); in any other category, or none,
 * it is subtracted from that category's expenses. Keep in step with KIND_SQL in src/worker/index.ts.
 */
export const kindOf = (amountCents: number, category: string | null | undefined): "expense" | "income" =>
  amountCents >= 0 && INCOME_CATEGORIES.includes((category ?? "").trim().toLowerCase()) ? "income" : "expense";
