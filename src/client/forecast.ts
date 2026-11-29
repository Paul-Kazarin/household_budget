export const UNCATEGORIZED = "Uncategorized";
export const DEFAULT_FORECAST_MONTHS = 24;
export const MAX_FORECAST_MONTHS = 60; // 5 years after the current month

export type ForecastItem = {
  date: string; // YYYY-MM-DD
  amount_cents: number; // expenses negative, income positive
  description: string;
  category: string;
  subcategory?: string | null;
  account: string | null;
  kind: "expense" | "income";
};

export type ForecastRow = {
  category: string;
  month: string; // YYYY-MM
  kind: "expense" | "income";
  total_cents: number;
};

type PaymentLike = {
  where_to: string;
  what_for: string;
  amount_cents: number;
  frequency: string; // weekly, biweekly, semimonthly, monthly, quarterly or yearly
  start_date: string | null; // first payment; every later payment follows from it
  end_date: string | null; // last possible payment: nothing is forecast after this date
  category: string | null;
  subcategory?: string | null;
  account: string | null;
};

type SourceLike = {
  who: string;
  where_from: string;
  frequency: string;
  amount_cents: number;
  start_date: string | null; // first payday; every later payday follows from it
  category: string | null;
  subcategory?: string | null;
  account: string | null; // bank account that receives the money
};

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m0: number, d: number) => `${y}-${pad(m0 + 1)}-${pad(d)}`; // m0 is 0-based
const daysInMonth = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();
const parse = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return { y, m0: m - 1, d };
};
const utcMs = (iso: string) => {
  const { y, m0, d } = parse(iso);
  return Date.UTC(y, m0, d);
};
const addDays = (iso: string, n: number) => {
  const dt = new Date(utcMs(iso) + n * 86_400_000);
  return ymd(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
};

export const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

/** The `count` months after the month of `today`, as YYYY-MM strings. */
export function futureMonths(today: Date, count = MAX_FORECAST_MONTHS): string[] {
  const out: string[] = [];
  for (let i = 1; i <= count; i++) out.push(monthKey(new Date(today.getFullYear(), today.getMonth() + i, 1)));
  return out;
}

/**
 * Paydays of an income source between rangeStart and rangeEnd (inclusive), none before its start date.
 * Weekly and every-2-weeks step in days from the start date. Twice a month uses the start day and the
 * day 15 days away (e.g. 5th and 20th). Monthly, quarterly, twice a year (every 6 months), yearly, every 2
 * years and every 3 years repeat the start day, shortened to the last day of shorter months.
 *
 * With `extendBackwards` the schedule also continues before the start date, so the paydays that fall
 * in the range are found even when the range lies before the start date. The page uses it only for
 * the current month, to compare the whole month's expected income with what really arrived.
 */
export function paydays(
  source: { frequency: string; start_date: string | null },
  rangeStart: string,
  rangeEnd: string,
  opts: { extendBackwards?: boolean } = {}
): string[] {
  if (!source.start_date) return [];
  const start = source.start_date;
  const back = opts.extendBackwards === true;
  const out: string[] = [];

  if (source.frequency === "weekly" || source.frequency === "biweekly") {
    const step = source.frequency === "weekly" ? 7 : 14;
    let d = start;
    // Whole steps from the start date to the first payday on or after rangeStart (negative = backwards).
    if (d < rangeStart || (back && d > rangeStart)) {
      const skip = Math.ceil((utcMs(rangeStart) - utcMs(start)) / 86_400_000 / step);
      d = addDays(start, skip * step);
    }
    for (; d <= rangeEnd; d = addDays(d, step)) out.push(d);
    return out;
  }

  const monthStep = {
    semimonthly: 1,
    monthly: 1,
    quarterly: 3,
    semiannual: 6,
    yearly: 12,
    biennial: 24,
    triennial: 36,
  }[source.frequency];
  if (!monthStep) return [];
  const s = parse(start);
  // Backwards: begin at the first period whose month is not before the range's first month.
  const firstIdx = parse(rangeStart).y * 12 + parse(rangeStart).m0;
  const n0 = back ? Math.min(0, Math.ceil((firstIdx - (s.y * 12 + s.m0)) / monthStep)) : 0;
  for (let n = n0; n < 2000; n++) {
    const idx = s.y * 12 + s.m0 + n * monthStep;
    const y = Math.floor(idx / 12);
    const m0 = idx % 12;
    if (ymd(y, m0, 1) > rangeEnd) break;
    const dim = daysInMonth(y, m0);
    const days =
      source.frequency === "semimonthly"
        ? [s.d, s.d <= 15 ? s.d + 15 : s.d - 15]
        : [s.d];
    for (const day of [...new Set(days.map((x) => Math.min(x, dim)))].sort((a, b) => a - b)) {
      const date = ymd(y, m0, day);
      if ((back || date >= start) && date >= rangeStart && date <= rangeEnd) out.push(date);
    }
  }
  return out;
}

/** The dates a payment falls on between rangeStart and rangeEnd (inclusive): its schedule, up to its end date. */
export function paymentDates(p: PaymentLike, rangeStart: string, rangeEnd: string): string[] {
  const last = p.end_date && p.end_date < rangeEnd ? p.end_date : rangeEnd;
  return last < rangeStart ? [] : paydays(p, rangeStart, last);
}
function expenseItem(p: PaymentLike, date: string): ForecastItem {
  return {
    date,
    amount_cents: -p.amount_cents,
    description: p.what_for ? `${p.where_to} - ${p.what_for}` : p.where_to,
    category: p.category ?? UNCATEGORIZED,
    subcategory: p.subcategory ?? null,
    account: p.account,
    kind: "expense",
  };
}

function incomeItem(s: SourceLike, date: string): ForecastItem {
  return {
    date,
    amount_cents: s.amount_cents,
    description: `${s.who} - ${s.where_from}`,
    category: s.category ?? UNCATEGORIZED,
    subcategory: s.subcategory ?? null,
    account: s.account,
    kind: "income",
  };
}

/**
 * Everything expected in the current month, the whole month including days already gone, so it
 * can be compared with what really happened (real transactions added or imported this month).
 */
export function currentMonthForecast(args: {
  payments: PaymentLike[];
  sources: SourceLike[];
  today: Date;
}): ForecastItem[] {
  const y = args.today.getFullYear();
  const m0 = args.today.getMonth();
  const items: ForecastItem[] = [];
  const first = ymd(y, m0, 1);
  const last = ymd(y, m0, daysInMonth(y, m0));
  // A payment is expected in the current month only from its start date on (unlike income, its schedule is not
  // continued backwards: a payment that has not started yet is not expected this month) and up to its end date.
  for (const p of args.payments) {
    for (const date of paymentDates(p, first, last)) items.push(expenseItem(p, date));
  }
  for (const s of args.sources) {
    // Continue the schedule backwards, so a source whose starting date is later still shows what is
    // expected this month.
    for (const date of paydays(s, first, last, { extendBackwards: true })) items.push(incomeItem(s, date));
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description));
}

/**
 * What is still expected in the current month: forecast minus real, as plain amounts (expenses
 * count as positive). Negative means the real amount is already greater than the forecast.
 */
export const forecastLeft = (forecastCents: number, realCents: number) =>
  Math.abs(forecastCents) - Math.abs(realCents);

/**
 * The cell under the Total row of the current month: the real total plus the forecasted total, both as
 * shown in that row (so for expenses both are negative). With real still below the forecast this is
 * simply the month's forecast; with real above it, the excess shows in both parts and is counted twice.
 */
export function monthExpectedTotal(
  forecastedTotalCents: number,
  realTotalCents: number
): { cents: number; real: number; forecasted: number } {
  const cents = realTotalCents + forecastedTotalCents;
  return { cents: cents === 0 ? 0 : cents, real: realTotalCents, forecasted: forecastedTotalCents };
}

/**
 * The Total of the current month's "forecasted" column: what is still expected, category by category.
 * A category whose real amount is already above its forecast (the pink cells) adds nothing, so the
 * excess is not counted. Expenses are negative, income positive. `forecasts` and `reals` map a
 * category to its forecast and real total in cents.
 */
export function forecastedTotal(
  forecasts: Map<string, number>,
  reals: Map<string, number>,
  kind: "expense" | "income"
): number {
  let left = 0;
  for (const [category, forecast] of forecasts) {
    left += Math.max(0, forecastLeft(forecast, reals.get(category) ?? 0));
  }
  return left === 0 ? 0 : kind === "expense" ? -left : left;
}

/**
 * Whether the Expenses cell "Real + forecasted" is greater than the Income one. Expenses are negative,
 * so their size is compared: -15502.67 is greater than 15264.00.
 */
export function expensesExceedIncome(expenseExpectedCents: number, incomeExpectedCents: number): boolean {
  return Math.abs(expenseExpectedCents) > incomeExpectedCents;
}

/**
 * The month's forecast (positive cents) that makes the "forecasted" half show `typedCents`, given what
 * is already real. Expenses take the typed amount without its sign (-300 and 300 both mean 300 left).
 * For income a negative amount means real income is already above the forecast. Null when that would
 * need a forecast below zero.
 */
export function forecastFromRemaining(
  typedCents: number,
  realCents: number,
  kind: "expense" | "income"
): number | null {
  const remaining = kind === "expense" ? Math.abs(typedCents) : typedCents;
  const forecast = Math.abs(realCents) + remaining;
  return forecast < 0 ? null : forecast;
}

/**
 * Puts the user's own forecasts in place of the calculated ones. Both maps hold signed totals by
 * category (expenses negative); an override holds a positive amount.
 */
export function applyForecastOverrides(
  calculated: Map<string, number>,
  overrides: { category: string; forecast_cents: number }[],
  kind: "expense" | "income"
): Map<string, number> {
  const out = new Map(calculated);
  const sign = kind === "expense" ? -1 : 1;
  for (const o of overrides) out.set(o.category, sign * o.forecast_cents || 0); // 0, never -0
  return out;
}

/**
 * The value shown in the "forecasted" half of the current month, and whether real is already greater
 * than the forecast (shown in pink). Expenses are shown as negative amounts like every other expense
 * figure, income as positive ones. For income a negative value also means real is greater.
 */
export function forecastedValue(
  forecastCents: number,
  realCents: number,
  kind: "expense" | "income"
): { cents: number; over: boolean } {
  const left = forecastLeft(forecastCents, realCents);
  const cents = kind === "expense" ? -Math.abs(left) : left;
  return { cents: cents === 0 ? 0 : cents, over: left < 0 }; // 0, never -0
}

/**
 * Builds the forecast: one item per expected payment and payday, for the `count` months after the
 * current one (at most 60). Real transactions dated in those months are not part of the forecast;
 * the page adds them on top.
 * Expenses come from Spending - Recurring Payments (from their start date at their frequency, up to their end date).
 * Income comes from the Earnings - Income (Net) table (from its starting date). Sources without a starting date
 * cannot be scheduled and are counted in `unscheduledSources`.
 */
export function generateForecast(args: {
  payments: PaymentLike[];
  sources: SourceLike[];
  today: Date;
  count?: number;
}): { items: ForecastItem[]; months: string[]; unscheduledSources: number } {
  const all = futureMonths(args.today, args.count);
  const months = all;
  const items: ForecastItem[] = [];

  const rangeStart = `${all[0]}-01`;
  const [ly, lm] = all[all.length - 1].split("-").map(Number);
  const rangeEnd = ymd(ly, lm - 1, daysInMonth(ly, lm - 1));
  for (const p of args.payments) {
    for (const date of paymentDates(p, rangeStart, rangeEnd)) items.push(expenseItem(p, date));
  }
  let unscheduledSources = 0;
  for (const s of args.sources) {
    if (!s.start_date) {
      unscheduledSources++;
      continue;
    }
    for (const date of paydays(s, rangeStart, rangeEnd)) items.push(incomeItem(s, date));
  }

  items.sort((a, b) => a.date.localeCompare(b.date) || a.description.localeCompare(b.description));
  return { items, months, unscheduledSources };
}

/** Adds up rows that share the same kind, month and category (e.g. real totals plus forecast totals). */
export function mergeRows(...lists: ForecastRow[][]): ForecastRow[] {
  const totals = new Map<string, ForecastRow>();
  for (const row of lists.flat()) {
    const key = `${row.kind}|${row.month}|${row.category}`;
    const existing = totals.get(key);
    if (existing) existing.total_cents += row.total_cents;
    else totals.set(key, { ...row });
  }
  return [...totals.values()];
}

/** Totals per kind, period (month by default) and category: the rows the Expenses and Income tables show. */
export function summarizeForecast(
  items: ForecastItem[],
  keyOf: (date: string) => string = (date) => date.slice(0, 7)
): ForecastRow[] {
  const totals = new Map<string, ForecastRow>();
  for (const it of items) {
    const month = keyOf(it.date);
    const key = `${it.kind}|${month}|${it.category}`;
    const row = totals.get(key) ?? { category: it.category, month, kind: it.kind, total_cents: 0 };
    row.total_cents += it.amount_cents;
    totals.set(key, row);
  }
  return [...totals.values()];
}
