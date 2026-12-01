/**
 * Periods for the tables: a day, a week (Monday to Sunday) or a month. A period is identified by its
 * key: the date (YYYY-MM-DD) for a day, the Monday's date for a week, YYYY-MM for a month.
 * Keys of one unit sort in time order as plain strings.
 */
export type Unit = "day" | "week" | "month";
export const UNITS: { value: Unit; label: string }[] = [
  { value: "day", label: "Days" },
  { value: "week", label: "Weeks" },
  { value: "month", label: "Months" },
];
/** Longest forecast shown by day or by week, counted from today, so the tables stay readable. */
export const MAX_FORECAST_DAYS = 180;
export const MAX_FORECAST_WEEKS = 104;
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (dt: Date) => `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
const utc = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
export const todayIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (iso: string, n: number) => ymd(new Date(utc(iso).getTime() + n * 86_400_000));
export const mondayOf = (iso: string) => addDays(iso, -((utc(iso).getUTCDay() + 6) % 7));
/** The key of the period a date (YYYY-MM-DD) falls in. */
export function keyOf(date: string, unit: Unit): string {
  return unit === "month" ? date.slice(0, 7) : unit === "week" ? mondayOf(date) : date;
}
export function firstDayOf(key: string, unit: Unit): string {
  return unit === "month" ? `${key}-01` : key;
}
export function lastDayOf(key: string, unit: Unit): string {
  if (unit === "day") return key;
  if (unit === "week") return addDays(key, 6);
  const [y, m] = key.split("-").map(Number);
  return ymd(new Date(Date.UTC(y, m, 0)));
}
export function nextKey(key: string, unit: Unit): string {
  return keyOf(addDays(lastDayOf(key, unit), 1), unit);
}
/** The key of the period before `key`. */
export function prevKey(key: string, unit: Unit): string {
  return keyOf(addDays(firstDayOf(key, unit), -1), unit);
}
/** Every key from `from` to `to`, both included. */
export function keysBetween(from: string, to: string, unit: Unit): string[] {
  const out: string[] = [];
  for (let k = from; k <= to; k = nextKey(k, unit)) out.push(k);
  return out;
}
const short = (iso: string, withYear: boolean) =>
  utc(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
/** Column label: "Nov 2026", "Nov 19, 2026" or "Nov 16 – 22" (a week; its full range is in the tooltip). */
export function labelOf(key: string, unit: Unit): string {
  if (unit === "month") {
    return utc(`${key}-01`).toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
  }
  if (unit === "day") return short(key, true);
  const end = addDays(key, 6);
  const sameMonth = key.slice(0, 7) === end.slice(0, 7);
  return sameMonth
    ? `${short(key, false)} – ${Number(end.slice(8))}`
    : `${short(key, false)} – ${short(end, false)}`;
}
/** Tooltip text with the full range. */
export function rangeText(key: string, unit: Unit): string {
  return unit === "week" ? `${short(key, true)} to ${short(addDays(key, 6), true)}` : labelOf(key, unit);
}
/**
 * The last day shown: the end of the forecast (`months` months after the current one), but at most
 * 180 days (days) or 104 weeks (weeks) from today, extended to the end of its period.
 */
export function horizonEnd(todayDate: Date, months: number, unit: Unit): string {
  const monthsEnd = ymd(new Date(Date.UTC(todayDate.getFullYear(), todayDate.getMonth() + months + 1, 0)));
  if (unit === "month") return monthsEnd;
  const today = todayIso(todayDate);
  const cap = addDays(today, unit === "day" ? MAX_FORECAST_DAYS : MAX_FORECAST_WEEKS * 7);
  return lastDayOf(keyOf(monthsEnd < cap ? monthsEnd : cap, unit), unit);
}
