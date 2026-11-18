export type Timing = "ahead" | "behind";

/**
 * Compares a payment's day of the month with today's date.
 * "ahead": the day is today or later this month. "behind": the day has already passed.
 * The day is capped to the month's length, so day 31 counts as the 28th in a 28-day February.
 */
export function dayTiming(dayOfMonth: number, today: Date): Timing {
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  return today.getDate() <= Math.min(dayOfMonth, daysInMonth) ? "ahead" : "behind";
}
