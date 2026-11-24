/** Moving money between your own accounts is not spending: the Expenses table leaves this category out. */
export const isTransfer = (category: string | null | undefined) =>
  (category ?? "").trim().toLowerCase() === "transfer";
