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
import { locale } from "./i18n";
/** Longest forecast shown by day or by week, counted from today, so the tables stay readable. */
/** The default number of periods of forecast for each way of showing, and the most one can ask for. */
export const DEFAULT_PERIODS: Record<Unit, number> = { month: 36, week: 104, day: 365 };
export const MAX_PERIODS: Record<Unit, number> = { month: 120, week: 520, day: 3650 };
/** Periods of the past the Account flow chart shows unless told otherwise: a quarter of the forecast, at least 1. */
export const defaultPast = (forecastPeriods: number) => Math.max(1, Math.round(forecastPeriods * 0.25));
/** The most periods of the past one can ask for. */
export const MAX_PAST: Record<Unit, number> = { month: 120, week: 520, day: 730 };
/** The months of forecast items needed to cover `periods` periods of a unit (generateForecast works in months). */
export const monthsFor = (periods: number, unit: Unit) =>
  unit === "month" ? periods : Math.ceil((periods * (unit === "week" ? 7 : 1)) / 30) + 1;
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
  utc(iso).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  });
/** Column label: "Nov 2026", "Nov 19, 2026" or "Nov 16 – 22" (a week; its full range is in the tooltip). */
export function labelOf(key: string, unit: Unit): string {
  if (unit === "month") {
    return utc(`${key}-01`).toLocaleDateString(locale, { month: "short", year: "numeric", timeZone: "UTC" });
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
 * The last day shown: the end of the forecast, `periods` periods after the current one (months, weeks or days
 * according to `unit`), extended to the end of its period.
 */
export function horizonEnd(todayDate: Date, periods: number, unit: Unit): string {
  if (unit === "month") return ymd(new Date(Date.UTC(todayDate.getFullYear(), todayDate.getMonth() + periods + 1, 0)));
  const today = todayIso(todayDate);
  return lastDayOf(keyOf(addDays(today, unit === "day" ? periods : periods * 7), unit), unit);
}
