import { useEffect, useState, type FormEvent } from "react";
import { type ImportRow } from "./csv";
import { AccountSelect, type Account } from "./AccountSelect";
import { CategorySelect } from "./CategorySelect";
import { SubcategorySelect, type Subcategory } from "./SubcategorySelect";
import type { Payment } from "./MonthlyPayments";
import type { Source } from "./IncomeSources";
import { AnnualSummary } from "./AnnualSummary";
import {
  currentMonthForecast,
  MAX_FORECAST_MONTHS,
  generateForecast,
  summarizeForecast,
  applyForecastOverrides,
  mergeRows,
  monthKey,
  monthExpectedTotal,
  forecastedTotal,
  expensesExceedIncome,
} from "./forecast";
import { cardStyle, panelStyle } from "./cardStyle";
import { CategoryFlowDialog, type FlowTarget } from "./CategoryFlowDialog";
import { TotalsDialog } from "./TotalsDialog";
import { firstPositiveDate } from "./cashForecast";
import { isSavingsAccount } from "./BankAccountsTable";
import { CASH_ACCOUNTS } from "./CashflowTable";
import { TransactionsDialog, type Detail, type Kind } from "./TransactionsDialog";
import { SummaryTable, monthLabel, type SummaryRow } from "./SummaryTable";
import { CashflowTable } from "./CashflowTable";
import { CashChart } from "./CashChart";
import { ForecastControls } from "./ForecastControls";
import { UpdateCheck } from "./UpdateCheck";
import { BankAccountsTable, LAST_TRANSACTIONS, type AccountBalance } from "./BankAccountsTable";
import { runningCash } from "./cashflow";
import { isTransfer } from "./transfer";
import {
  firstDayOf,
  horizonEnd,
  keyOf,
  keysBetween,
  lastDayOf,
  todayIso,
  addDays,
  DEFAULT_PERIODS,
  MAX_PERIODS,
  MAX_PAST,
  defaultPast,
  monthsFor,
  type Unit,
} from "./period";
import { ReviewDialog, UploadDialog, type Category, type ImportResult } from "./ImportDialogs";
import { SectionTitle, useSection } from "./sections";
import { plural, t } from "./i18n";
import { estimatedMonthlyExpensesCents, estimatedMonthlyIncomeCents } from "./income";
import { fmt } from "./tableStyles";


type ForecastOverride = {
  kind: "expense" | "income";
  category_id: number | null;
  category: string | null;
  forecast_cents: number;
};

const NO_FORECAST = new Map<string, number>();
export function Dashboard() {
  // Real totals. In Days and Weeks they are loaded per day and grouped here; `summaryUnit` says which
  // load the rows belong to, so rows of another unit are never shown for a moment after switching.
  const [summaryRows, setSummary] = useState<SummaryRow[]>([]);
  const [summaryUnit, setSummaryUnit] = useState<Unit>("month");
  const [unit, setUnit] = useState<Unit>("month");
  // Real totals of the account chosen for the Account flow row and chart (same unit rules). `flowLoaded`
  // says which unit and account they belong to, so stale rows are never shown after a change.
  const [flowRows, setFlowRows] = useState<SummaryRow[]>([]);
  const [flowLoaded, setFlowLoaded] = useState("");
  // The account chosen in the Account flow dropdown; the last choice is remembered in this browser.
  // It is an account id, or CASH_ACCOUNTS for the total of all the cash accounts (everything except Savings).
  const [flowChoice, setFlowChoice] = useState<number | typeof CASH_ACCOUNTS | null>(() => {
    const raw = localStorage.getItem("accountFlowId");
    if (raw === CASH_ACCOUNTS) return CASH_ACCOUNTS;
    const saved = Number(raw);
    return Number.isInteger(saved) && saved > 0 ? saved : null;
  });
  const summary = summaryUnit === (unit === "month" ? "month" : "day") ? summaryRows : [];
  const flowKey = (u: Unit, id: number | typeof CASH_ACCOUNTS | null) => `${u === "month" ? "month" : "day"}:${id}`;
  const [payments, setPayments] = useState<Payment[]>([]);
  const [balances, setBalances] = useState<AccountBalance[]>([]);
  // Balances at the end of the previous month: the cash at the start of the current month.
  const [startBalances, setStartBalances] = useState<AccountBalance[]>([]);
  const [overrides, setOverrides] = useState<ForecastOverride[]>([]);
  const [incomeSources, setIncomeSources] = useState<Source[]>([]);
  // The two monthly estimates next to the Expenses, Income and Cashflow title wait until both lists have arrived.
  const [incomeLoaded, setIncomeLoaded] = useState(false);
  const [paymentsLoaded, setPaymentsLoaded] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  // The saved choice if that account still exists, otherwise Chase (if there is one), otherwise the first account.
  const cashAccounts = accounts.filter((a) => !isSavingsAccount({ type: a.type ?? null }));
  const flowId: number | typeof CASH_ACCOUNTS | null =
    flowChoice === CASH_ACCOUNTS && cashAccounts.length > 0
      ? CASH_ACCOUNTS
      : accounts.find((a) => a.id === flowChoice)?.id ??
    accounts.find((a) => a.name.trim().toLowerCase() === "chase")?.id ??
    accounts[0]?.id ??
    null;
  const chooseFlowAccount = (id: number | typeof CASH_ACCOUNTS) => {
    setFlowChoice(id);
    localStorage.setItem("accountFlowId", String(id));
  };
  const [manualAccountId, setManualAccountId] = useState<number | null>(null);
  const [manualCategoryId, setManualCategoryId] = useState<number | null>(null);
  const [manualSubcategoryId, setManualSubcategoryId] = useState<number | null>(null);
  const [manualToAccountId, setManualToAccountId] = useState<number | null>(null);
  const [subcategories, setSubcategories] = useState<Subcategory[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [stage, setStage] = useState<"closed" | "upload" | "review">("closed");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);
  const addSection = useSection("Add transactions");
  const analysisSection = useSection("Expenses, Income and Cashflow");
  const [totalsOpen, setTotalsOpen] = useState(false);
  const [detailsOf, setDetailsOf] = useState<FlowTarget | null>(null); // the category whose Details chart is open
  // The forecast length in periods, one number for each way of showing (months, weeks, days). `…Typing` holds what is
  // being typed while it is not yet a usable number; it is null when the box just shows the number in use.
  const [forecastBy, setForecastBy] = useState<Record<Unit, number>>({ ...DEFAULT_PERIODS });
  const [forecastTyping, setForecastTyping] = useState<string | null>(null);
  // Periods of the past the Account flow chart shows; null = automatic (25% of the forecast).
  const [pastBy, setPastBy] = useState<Record<Unit, number | null>>({ month: null, week: null, day: null });
  const [pastTyping, setPastTyping] = useState<string | null>(null);

  // Balances count every transaction through today (local date). `before` is the last day of the previous
  // month: the balances on that day are the cash at the start of the current month (for the Cashflow table).
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const balanceWindow = () => {
    const now = new Date();
    const to = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    const prev = new Date(now.getFullYear(), now.getMonth(), 0);
    return { to, before: `${prev.getFullYear()}-${pad2(prev.getMonth() + 1)}-${pad2(prev.getDate())}` };
  };

  const load = async () => {
    const w = balanceWindow();
    const period = unit === "month" ? "" : "period=day";
    const [sum, bal, startBal, flow] = await Promise.all([
      fetch(`/api/summary?${period}`),
      fetch(`/api/balances?to=${w.to}`),
      fetch(`/api/balances?to=${w.before}`),
      flowId === null
        ? null
        : flowId === CASH_ACCOUNTS
          ? fetch(`/api/summary?account_ids=${cashAccounts.map((a) => a.id).join(",")}&${period}`)
          : fetch(`/api/summary?account_id=${flowId}&${period}`),
    ]);
    if (!sum.ok || !bal.ok || !startBal.ok) return setError(t("Failed to load data"));
    if (flow?.ok) {
      setFlowRows(await flow.json());
      setFlowLoaded(flowKey(unit, flowId));
    }
    setSummary(await sum.json());
    setSummaryUnit(unit === "month" ? "month" : "day");
    setBalances(await bal.json());
    setStartBalances(await startBal.json());
  };

  // The user's own forecasts for the current month (see the "forecasted" half of the tables).
  const loadOverrides = async () => {
    const res = await fetch(`/api/forecast-overrides?month=${monthKey(new Date())}`);
    if (res.ok) setOverrides(await res.json());
  };

  const loadPayments = async () => {
    const res = await fetch("/api/monthly-payments");
    if (res.ok) {
      setPayments(await res.json());
      setPaymentsLoaded(true);
    } else setError(t("Failed to load monthly payments"));
  };

  const loadIncomeSources = async () => {
    const res = await fetch("/api/income-sources");
    if (res.ok) {
      setIncomeSources(await res.json());
      setIncomeLoaded(true);
    } else setError(t("Failed to load income"));
  };

  const loadAccounts = async () => {
    const res = await fetch("/api/accounts");
    if (res.ok) setAccounts(await res.json());
  };

  const loadCategories = async () => {
    const res = await fetch("/api/categories");
    if (res.ok) setCategories(await res.json());
  };
  const loadSubcategories = async () => {
    const res = await fetch("/api/subcategories");
    if (res.ok) setSubcategories(await res.json());
  };

  useEffect(() => {
    load();
  }, [unit, flowId]);
  useEffect(() => {
    loadCategories();
    loadSubcategories();
    loadAccounts();
    loadPayments();
    loadIncomeSources();
    loadOverrides();
  }, []);

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (manualAccountId === null) return setError(t("Choose a bank account."));
    const f = new FormData(form);
    const cents = Math.round(Number(f.get("amount")) * 100);
    let res: Response;
    if (isTransferForm) {
      // Two transactions: the amount leaves the "From" account and arrives in the "To" account. The sign
      // typed does not matter.
      if (manualToAccountId === null) return setError(t("Choose the account the money goes to."));
      if (manualToAccountId === manualAccountId) return setError(t("Choose two different accounts."));
      if (!cents) return setError(t("Enter an amount."));
      res = await fetch("/api/transfers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: f.get("date"),
          amount_cents: Math.abs(cents),
          description: String(f.get("payee") ?? "").trim(),
          category_id: manualCategoryId,
          subcategory_id: manualSubcategoryId,
          from_account_id: manualAccountId,
          to_account_id: manualToAccountId,
        }),
      });
    } else {
      res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: f.get("date"),
          amount_cents: cents,
          description: String(f.get("payee") ?? "").trim(),
          category_id: manualCategoryId,
          subcategory_id: manualSubcategoryId,
          account_id: manualAccountId,
        }),
      });
    }
    if (!res.ok) return setError(isTransferForm ? t("Failed to add the transfer") : t("Failed to add transaction"));
    setError("");
    form.reset();
    setManualCategoryId(null);
    setManualSubcategoryId(null);
    setManualToAccountId(null);
    load();
  };

  const forecastPeriods = forecastBy[unit];
  const pastAuto = defaultPast(forecastPeriods);
  const pastPeriods = pastBy[unit] ?? pastAuto;
  // Typing in the forecast or the past box: more than the maximum snaps to it, a valid whole number is used straight
  // away, anything else (empty, half-typed) waits and the last valid number stays in use.
  const changeForecastText = (text: string) => {
    const n = Number(text);
    if (text !== "" && Number.isInteger(n) && n > MAX_PERIODS[unit]) {
      setForecastTyping(null);
      setForecastBy({ ...forecastBy, [unit]: MAX_PERIODS[unit] });
      return;
    }
    setForecastTyping(text);
    if (text !== "" && Number.isInteger(n) && n >= 1) setForecastBy({ ...forecastBy, [unit]: n });
  };
  const changePastText = (text: string) => {
    const n = Number(text);
    if (text !== "" && Number.isInteger(n) && n > MAX_PAST[unit]) {
      setPastTyping(null);
      setPastBy({ ...pastBy, [unit]: MAX_PAST[unit] });
      return;
    }
    setPastTyping(text);
    if (text !== "" && Number.isInteger(n) && n >= 0) setPastBy({ ...pastBy, [unit]: n });
  };
  // Leaving the past box empty goes back to the automatic 25% of the forecast.
  const finishPastText = () => {
    if (pastTyping === "") setPastBy({ ...pastBy, [unit]: null });
    setPastTyping(null);
  };
  const changeUnit = (u: Unit) => {
    setUnit(u);
    setForecastTyping(null);
    setPastTyping(null);
  };
  // The Transfer category turns the form into a transfer between two accounts: the "To" dropdown appears.
  const isTransferForm = isTransfer(categories.find((c) => c.id === manualCategoryId)?.name);
  // The same two settings are shown in the heading of Expenses, Income, Cashflow and Account flow.
  const forecastControls = (where: string) => (
    <ForecastControls
      where={where}
      text={forecastTyping ?? String(forecastPeriods)}
      onTextChange={changeForecastText}
      onBlur={() => setForecastTyping(null)}
      unit={unit}
      onUnitChange={changeUnit}
      past={
        where === "Account flow"
          ? { text: pastTyping ?? String(pastPeriods), onTextChange: changePastText, onBlur: finishPastText, max: MAX_PAST[unit], auto: pastAuto }
          : undefined
      }
    />
  );
  const closeImport = () => {
    setStage("closed");
    setRows([]);
    setWarnings([]);
  };

  const imported = (r: ImportResult) => {
    closeImport();
    const parts = [t("Imported {n} transactions.", { n: r.imported })];
    if (r.skipped_duplicates) parts.push(t("Skipped {n} already imported.", { n: r.skipped_duplicates }));
    if (r.suspicious) {
      parts.push(
        r.email_sent
          ? t("Emailed {n} suspicious transactions.", { n: r.suspicious })
          : t("{n} suspicious transactions were saved and flagged, but the email was not sent ({note}).", { n: r.suspicious, note: r.email_note ?? "" })
      );
    }
    setNotice(parts.join(" "));
    load();
  };

  // Forecast for the chosen number of months after the current one (at most 60): every expected payment (Monthly payments, by
  // day of month up to the last payment date) and payday (Income, from its starting date).
  // Future months also show real transactions already dated there, added to the forecast.
  const today = new Date();
  const currentMonth = monthKey(today);
  const forecast = generateForecast({
    payments,
    sources: incomeSources,
    count: Math.min(MAX_FORECAST_MONTHS, monthsFor(forecastPeriods, unit)),
    today,
  });
  // The whole current month's forecast by category: the tables compare it with the real amounts.
  const currentItems = currentMonthForecast({ payments, sources: incomeSources, today });
  const todayStr = todayIso(today);
  const currentKey = keyOf(todayStr, unit); // the current month, day or week
  // Days and weeks: what is still expected after today (the rest of this month, then the forecast),
  // up to the end of the forecast shown. Real transactions come from the per-day totals.
  const end = horizonEnd(today, forecastPeriods, unit);
  const planned =
    unit === "month"
      ? []
      : [...currentItems.filter((i) => i.date > todayStr), ...forecast.items].filter((i) => i.date <= end);
  const dayRows: SummaryRow[] =
    unit === "month" ? [] : mergeRows(summary, summarizeForecast(planned, (d) => d)).filter((r) => r.month <= end);
  const allRows: SummaryRow[] =
    unit === "month"
      ? mergeRows(summary, summarizeForecast(forecast.items))
      : mergeRows(dayRows.map((r) => ({ ...r, month: keyOf(r.month, unit) })));
  const calculatedForecastBy = (kind: "expense" | "income") => {
    const byCategory = new Map<string, number>();
    for (const i of currentItems) {
      if (i.kind === kind) byCategory.set(i.category, (byCategory.get(i.category) ?? 0) + i.amount_cents);
    }
    return byCategory;
  };
  // The Expenses and Income tables leave out the Transfer category (money moving between your own accounts).
  // Cash and balances still count it, because it does move money between accounts.
  const withoutTransfers = (m: Map<string, number>) => new Map([...m].filter(([category]) => !isTransfer(category)));
  // With the user's own adjustments applied.
  // Current month's "Fact + Plan" for one table (same sum the table shows).
  const expectedOf = (kind: "expense" | "income", rows: SummaryRow[] = allRows) => {
    const reals = new Map<string, number>();
    for (const r of rows) {
      if (r.kind === kind && r.month === currentMonth && !isTransfer(r.category))
        reals.set(r.category, (reals.get(r.category) ?? 0) + r.total_cents);
    }
    const realTotal = [...reals.values()].reduce((sum, v) => sum + v, 0);
    return monthExpectedTotal(forecastedTotal(withoutTransfers(currentForecastBy(kind)), reals, kind), realTotal).cents;
  };
  // The same Fact + Plan per category (they add up to expectedOf), for the Annual summary.
  const expectedByCategory = (kind: "expense" | "income", rows: SummaryRow[]) => {
    const reals = new Map<string, number>();
    for (const r of rows) {
      if (r.kind === kind && r.month === currentMonth && !isTransfer(r.category))
        reals.set(r.category, (reals.get(r.category) ?? 0) + r.total_cents);
    }
    const forecasts = withoutTransfers(currentForecastBy(kind));
    const out = new Map<string, number>();
    for (const category of new Set([...reals.keys(), ...forecasts.keys()])) {
      const real = reals.get(category) ?? 0;
      const f = forecasts.get(category);
      out.set(category, real + (f === undefined ? 0 : forecastedTotal(new Map([[category, f]]), new Map([[category, real]]), kind)));
    }
    return out;
  };
  // The Expenses or Income total of one period, as the tables' Total row (Transfers left out). The current month is
  // Fact + Plan (the cell under the Total row); a current day or week already holds the real amounts plus the rest.
  const totalOf = (kind: "expense" | "income", key: string) =>
    unit === "month" && key === currentKey
      ? expectedOf(kind)
      : allRows.filter((r) => r.kind === kind && r.month === key && !isTransfer(r.category)).reduce((s, r) => s + r.total_cents, 0);
  // When the Cash accounts total gets above zero: today's total plus the forecast items dated after today that belong to
  // those accounts (the rest of this month, then the forecast months).
  const cashNames = new Set(balances.filter((b) => !isSavingsAccount(b)).map((b) => b.name));
  const cashTotal = balances.filter((b) => !isSavingsAccount(b)).reduce((s, b) => s + b.balance_cents, 0);
  const positiveForecast = {
    date: firstPositiveDate(
      cashTotal,
      [...currentItems, ...forecast.items].filter((i) => i.account !== null && cashNames.has(i.account)),
      todayStr
    ),
    horizon: `${forecastPeriods} ${unit === "month" ? plural(forecastPeriods, ["month", "months"], ["месяц", "месяца", "месяцев"]) : unit === "week" ? plural(forecastPeriods, ["week", "weeks"], ["неделя", "недели", "недель"]) : plural(forecastPeriods, ["day", "days"], ["день", "дня", "дней"])}`,
  };
  const currentForecastBy = (kind: "expense" | "income") =>
    applyForecastOverrides(
      calculatedForecastBy(kind),
      overrides
        .filter((o) => o.kind === kind)
        .map((o) => ({ category: o.category ?? "Uncategorized", forecast_cents: o.forecast_cents })),
      kind
    );
  const editForecast = (kind: "expense" | "income") => async (category: string, forecastCents: number | null) => {
    const categoryId = category === "Uncategorized" ? null : (categories.find((c) => c.name === category)?.id ?? null);
    if (category !== "Uncategorized" && categoryId === null) return setError(t("Unknown category."));
    const month = monthKey(new Date());
    const res =
      forecastCents === null
        ? await fetch(
            `/api/forecast-overrides?month=${month}&kind=${kind}${categoryId === null ? "" : `&category_id=${categoryId}`}`,
            { method: "DELETE" }
          )
        : await fetch("/api/forecast-overrides", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ month, kind, category_id: categoryId, forecast_cents: forecastCents }),
          });
    if (!res.ok) return setError(t("Could not save the forecast."));
    setError("");
    await loadOverrides();
  };
  // Columns. Months: those with data plus the forecast months. Days and weeks: every period from the
  // earliest real transaction (at most a year back for days, two years for weeks) to the end of the forecast.
  // The columns reach back at least a year (days) or two years (weeks), and further when the chart is asked for more.
  const pastStart = addDays(todayStr, unit === "day" ? -Math.max(365, pastPeriods) : -Math.max(728, pastPeriods * 7));
  const firstData = summary.reduce((min, r) => (r.month < min ? r.month : min), todayStr);
  const months =
    unit === "month"
      ? (() => {
          // Every month from the earliest one with data to the last forecast month, so gaps show as empty columns.
          const known = [...summary.map((r) => r.month), ...forecast.months, currentMonth].sort();
          return keysBetween(known[0], known[known.length - 1], "month");
        })()
      : keysBetween(keyOf(firstData > pastStart ? firstData : pastStart, unit), keyOf(end, unit), unit);
  // Every period after the current one is in the future, shown in blue.
  const projectedMonths = new Set(months.filter((m) => m > currentKey));
  // Cash at the start of the current month: the balances at the end of the previous month.
  const startCash = startBalances.reduce((sum, b) => sum + b.balance_cents, 0);
  // Cash at the end of each period for one set of real rows: all accounts (`account` null) or one account.
  const cashFor = (realRows: SummaryRow[], accountNames: Set<string> | null, start: number): Map<string, number> => {
    const account = accountNames; // null = all accounts
    const mine = (i: { account: string | null }) => account === null || (i.account !== null && account.has(i.account));
    if (unit === "month") {
      const rows = mergeRows(realRows, summarizeForecast(forecast.items.filter(mine)));
      // The current month's change is its Income plus Expenses "Fact + Plan" (expenses are negative),
      // so it follows real transactions and forecast adjustments automatically. For one account the
      // forecast is the calculated one: adjustments are made for all accounts together.
      const expected = (kind: "expense" | "income") => {
        const reals = new Map<string, number>();
        for (const r of rows) {
          if (r.kind === kind && r.month === currentMonth) reals.set(r.category, (reals.get(r.category) ?? 0) + r.total_cents);
        }
        const realTotal = [...reals.values()].reduce((sum, v) => sum + v, 0);
        const forecastMap =
          account === null
            ? currentForecastBy(kind)
            : (() => {
                const byCategory = new Map<string, number>();
                for (const i of currentItems) {
                  if (i.kind === kind && mine(i)) byCategory.set(i.category, (byCategory.get(i.category) ?? 0) + i.amount_cents);
                }
                return byCategory;
              })();
        return monthExpectedTotal(forecastedTotal(forecastMap, reals, kind), realTotal).cents;
      };
      const cashRows = [
        ...rows.filter((r) => r.month !== currentMonth),
        { month: currentMonth, total_cents: expected("income") + expected("expense") },
      ];
      return runningCash(months, cashRows, start, currentMonth);
    }
    // Day by day from the start of the current month (real up to today, forecast after), then the cash
    // at the end of each day or week is read off.
    const byDayRows = mergeRows(realRows, summarizeForecast(planned.filter(mine), (d) => d)).filter((r) => r.month <= end);
    const monthStart = `${currentMonth}-01`;
    const first = firstDayOf(months[0], unit);
    const days = keysBetween(first < monthStart ? first : monthStart, lastDayOf(months[months.length - 1], unit), "day");
    const byDay = runningCash(days, byDayRows, start, monthStart);
    return new Map(months.map((k) => [k, byDay.get(lastDayOf(k, unit)) ?? start]));
  };
  const cash = cashFor(summary, null, startCash);
  // The account (or the group of cash accounts) behind the Account flow row and chart.
  const flowAccount = flowId === CASH_ACCOUNTS ? null : accounts.find((a) => a.id === flowId);
  const flowNames =
    flowId === CASH_ACCOUNTS ? new Set(cashAccounts.map((a) => a.name)) : flowAccount ? new Set([flowAccount.name]) : null;
  const flowStart =
    flowId === CASH_ACCOUNTS
      ? startBalances.filter((b) => cashAccounts.some((a) => a.id === b.id)).reduce((s, b) => s + b.balance_cents, 0)
      : (startBalances.find((b) => b.id === flowId)?.balance_cents ?? 0);
  const flowCash = flowNames
    ? cashFor(flowLoaded === flowKey(unit, flowId) ? flowRows : [], flowNames, flowStart)
    : null;
  // Saldo: total income minus total expenses of each period (expenses are negative, so their sum).
  const saldo = new Map(months.map((k) => [k, totalOf("income", k) + totalOf("expense", k)]));
  const flowLabel = flowId === CASH_ACCOUNTS ? t("Cash accounts") : (flowAccount?.name ?? t("All accounts"));
  // Forecast items behind the clicked cell when it has any (real ones are loaded by the dialog).
  const forecastDetail = (() => {
    if (!detail || detail.accountId !== undefined) return null;
    const match = (i: { kind: Kind; category: string }) =>
      i.kind === detail.kind && (detail.category === null || i.category === detail.category);
    if (unit === "month") {
      return projectedMonths.has(detail.month)
        ? forecast.items.filter((i) => match(i) && i.date.startsWith(detail.month))
        : null;
    }
    const from = firstDayOf(detail.month, unit);
    const to = lastDayOf(detail.month, unit);
    const items = planned.filter((i) => match(i) && i.date >= from && i.date <= to);
    return projectedMonths.has(detail.month) || items.length > 0 ? items : null;
  })();
  const detailTitle = detail?.accountId !== undefined
    ? (accounts.find((a) => a.id === detail.accountId)?.name ?? t("Account"))
    : detail
    ? `${projectedMonths.has(detail.month) ? t("Forecast") + " · " : ""}${detail.kind === "expense" ? t("Expenses") : t("Income")} · ${detail.category ?? t("All categories")} · ${monthLabel(detail.month, unit)}`
    : "";
  const select = (kind: Kind) => (category: string | null, month: string) =>
    setDetail({ category, month, kind, unit });

  return (
    <main style={{ fontFamily: "sans-serif", position: "relative" }}>
      {/* Top: two halves. Left (a little narrower than the right, 48.5 : 51.5) has the header, Add transactions, Cash accounts and
          Savings; right has the Account flow chart and the Annual summary. minWidth 0 lets wide tables scroll inside their half. */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 97fr) minmax(0, 103fr)" }}>
      <div style={{ ...panelStyle, borderRight: "1px solid var(--border)" }}>
      {notice && <p style={{ background: "var(--notice)", padding: 8, margin: 0 }}>{notice}</p>}
      {error && <p style={{ color: "var(--err)", margin: 0 }}>{error}</p>}
      <section aria-label={t("Add transactions")} style={cardStyle}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <SectionTitle id={addSection.id} open={addSection.open} onToggle={addSection.toggle} style={{ marginTop: 0 }}>{t("Add transactions")}</SectionTitle>
        <button onClick={() => setStage("upload")}>{t("Import transactions")}</button>
      </div>
      {addSection.open && (
      <form onSubmit={add} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <AccountSelect
          accounts={accounts}
          value={manualAccountId}
          onChange={setManualAccountId}
          onCreated={loadAccounts}
          label={t("From/To")}
          excludeId={isTransferForm ? manualToAccountId : null}
        />
        {isTransferForm && (
          <AccountSelect
            accounts={accounts}
            value={manualToAccountId}
            onChange={setManualToAccountId}
            onCreated={loadAccounts}
            label={t("To")}
            ariaLabel={t("To bank account")}
            excludeId={manualAccountId}
          />
        )}
        <input name="date" type="date" required defaultValue={balanceWindow().to} />
        <input name="amount" type="number" step="0.01" required placeholder="-12.50" />
        <input name="payee" aria-label={t("Payee")} placeholder={t("Payee (optional)")} maxLength={500} style={{ flex: 1, minWidth: 140 }} />
        <CategorySelect
          categories={categories}
          value={manualCategoryId}
          onChange={(id) => {
            setManualCategoryId(id);
            setManualSubcategoryId(null);
            setManualToAccountId(null);
          }}
          onCreated={loadCategories}
        />
        <SubcategorySelect
          subcategories={subcategories}
          categoryId={manualCategoryId}
          value={manualSubcategoryId}
          onChange={setManualSubcategoryId}
        />
        <button>{t("Add")}</button>
      </form>
      )}
      </section>
      <BankAccountsTable
        positive={positiveForecast}
        balances={balances}
        to={balanceWindow().to}
        onSelect={(a) =>
          setDetail({ category: null, month: "", kind: null, accountId: a.id, to: balanceWindow().to, showBalance: true, limit: LAST_TRANSACTIONS })
        }
      />
      </div>
      <div style={panelStyle}>
      <CashChart months={months} cash={flowCash ?? cash} accountName={flowLabel} pastPeriods={pastPeriods} accounts={accounts} cashOption={cashAccounts.length > 0} accountId={flowId} onAccountChange={chooseFlowAccount} currentMonth={currentKey} unit={unit} controls={forecastControls("Account flow")} />
        <AnnualSummary
          payments={payments}
          sources={incomeSources}
          version={summaryRows}
          currentItems={currentItems}
          currentByCategory={(kind, monthlyRows) => expectedByCategory(kind, monthlyRows as SummaryRow[])}
        />
      </div>
      </div>
      {/* Below: the Expenses, Income and Cashflow tables use the full width of the page. */}
      <div style={{ ...panelStyle, borderTop: "1px solid var(--border)" }}>
      {/* One section for the three tables, full width. Its sub-sections are plain headings (they do not open and close). */}
      <section aria-label={t("Expenses, Income and Cashflow")} style={cardStyle}>
        <SectionTitle
          id={analysisSection.id}
          open={analysisSection.open}
          onToggle={analysisSection.toggle}
          style={{ marginTop: 0 }}
          extra={
            incomeLoaded && paymentsLoaded ? (() => {
              const income = estimatedMonthlyIncomeCents(incomeSources);
              const expenses = estimatedMonthlyExpensesCents(payments);
              const net = income - expenses;
              return (
              <span data-monthly-estimates style={{ fontSize: 15, fontWeight: "normal", marginLeft: 22, color: "var(--muted)" }}>
                <span data-estimate="income" title={t("The Estimated monthly total of the Earnings tab: what you expect to receive in an average month.")}>
                  {t("Estimated Monthly Income")}: <strong style={{ color: "var(--text)" }}>{fmt(income)}</strong>
                </span>
                <span data-estimate="expenses" title={t("The Total per month of the Spendings tab: what your recurring payments add up to in an average month (payments that start after this month and payments that have ended are not included).")} style={{ marginLeft: 22 }}>
                  {t("Estimated Monthly Expenses")}: <strong style={{ color: "var(--text)" }}>{fmt(expenses)}</strong>
                </span>
                <span data-estimate="net" title={t("Estimated Monthly Income minus Estimated Monthly Expenses. Red when you expect to spend more than you receive.")} style={{ marginLeft: 22 }}>
                  {t("Monthly Net")}: <strong data-negative={net < 0 ? "true" : undefined} style={{ color: net < 0 ? "var(--neg)" : "var(--text)" }}>{fmt(net)}</strong>
                </span>
              </span>
              );
            })() : null
          }
        >
          {t("Expenses, Income and Cashflow")}
        </SectionTitle>
        {analysisSection.open && (
          <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
            <div>
              <SummaryTable
                embedded
                title="Expenses"
                controls={forecastControls("Expenses")}
                expectedExceedsIncome={unit === "month" && expensesExceedIncome(expectedOf("expense"), expectedOf("income"))}
                kind="expense"
                rows={allRows.filter((r) => r.kind === "expense" && !isTransfer(r.category))}
                months={months}
                projectedMonths={projectedMonths}
                currentMonth={currentKey}
                unit={unit}
                currentItems={currentItems.filter((i) => i.kind === "expense")}
                forecastItems={forecast.items.filter((i) => i.kind === "expense")}
                currentForecast={unit === "month" ? withoutTransfers(currentForecastBy("expense")) : NO_FORECAST}
                calculatedForecast={unit === "month" ? withoutTransfers(calculatedForecastBy("expense")) : NO_FORECAST}
                onEditForecast={editForecast("expense")}
                projectionSource={t("Spending - Recurring Payments")}
                onSelect={select("expense")}
                onTotals={() => setTotalsOpen(true)}
                hasDetails={(name) => categories.some((c) => c.name === name)}
                onCategory={(name) => {
                  const c = categories.find((x) => x.name === name);
                  if (c) setDetailsOf({ categoryId: c.id, categoryName: c.name });
                }}
              />
            </div>
            <div style={{ borderTop: "1px solid var(--line)", paddingTop: 22 }}>
              <SummaryTable
                embedded
                title="Income"
                controls={forecastControls("Income")}
                kind="income"
                rows={allRows.filter((r) => r.kind === "income" && !isTransfer(r.category))}
                months={months}
                projectedMonths={projectedMonths}
                currentMonth={currentKey}
                unit={unit}
                currentItems={currentItems.filter((i) => i.kind === "income")}
                forecastItems={forecast.items.filter((i) => i.kind === "income")}
                currentForecast={unit === "month" ? withoutTransfers(currentForecastBy("income")) : NO_FORECAST}
                calculatedForecast={unit === "month" ? withoutTransfers(calculatedForecastBy("income")) : NO_FORECAST}
                onEditForecast={editForecast("income")}
                projectionSource={t("the Earnings - Income (Net) table (paydays from each starting date)")}
                onSelect={select("income")}
                onTotals={() => setTotalsOpen(true)}
                hasDetails={(name) => categories.some((c) => c.name === name)}
                onCategory={(name) => {
                  const c = categories.find((x) => x.name === name);
                  if (c) setDetailsOf({ categoryId: c.id, categoryName: c.name });
                }}
              />
            </div>
            <div style={{ borderTop: "1px solid var(--line)", paddingTop: 22 }}>
              <CashflowTable
                embedded
                controls={forecastControls("Cashflow")}
                months={months}
                balance={cash}
                accountFlow={flowCash}
                saldo={saldo}
                accounts={accounts}
                cashOption={cashAccounts.length > 0}
                accountId={flowId}
                onAccountChange={chooseFlowAccount}
                projectedMonths={projectedMonths}
                currentMonth={currentKey}
                unit={unit}
              />
            </div>
          </div>
        )}
      </section>

      </div>

      <TransactionsDialog
        subcategories={subcategories}
        detail={detail}
        forecast={forecastDetail}
        categories={categories}
        accounts={accounts}
        title={detailTitle}
        onClose={() => setDetail(null)}
        onChanged={load}
      />
      <UploadDialog
        open={stage === "upload"}
        accounts={accounts}
        onAccountsChanged={loadAccounts}
        onClose={closeImport}
        onParsed={(r, w) => {
          setRows(r);
          setWarnings(w);
          setStage("review");
        }}
      />
      <ReviewDialog
        subcategories={subcategories}
        open={stage === "review"}
        warnings={warnings}
        rows={rows}
        categories={categories}
        onChange={setRows}
        onCategoriesChanged={loadCategories}
        onClose={closeImport}
        onImported={imported}
      />
      <TotalsDialog
        open={totalsOpen}
        onClose={() => setTotalsOpen(false)}
        unit={unit}
        keys={months}
        currentKey={currentKey}
        expenses={(k) => totalOf("expense", k)}
        income={(k) => totalOf("income", k)}
      />
      <CategoryFlowDialog target={detailsOf} onClose={() => setDetailsOf(null)} />
      <UpdateCheck />
    </main>
  );
}
