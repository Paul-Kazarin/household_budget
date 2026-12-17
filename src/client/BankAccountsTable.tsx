import { cardStyle } from "./cardStyle";
import { PROJECTED_LABEL, fmt, td, th } from "./tableStyles";
import { SectionTitle, useSection } from "./sections";
import { t } from "./i18n";
export type AccountBalance = {
  id: number;
  name: string;
  /** Name of the account's type (Checking, Saving, ...), null when it has none. */
  type: string | null;
  initial_balance_cents: number;
  balance_cents: number;
  /** Day of the month the statement closes (1 to 31), null when not set. */
  statement_day: number | null;
};
export const LAST_TRANSACTIONS = 10;
/**
 * Accounts whose type is one of these go to the "Savings" table on the right. Every other account (checking,
 * credit, HELOC principal, rewards, cash, and any type you add later or none) goes to "Cash accounts".
 */
export const SAVINGS_TYPES = ["cryptocurrency", "retirement", "saving", "stock"];
export const isSavingsAccount = (b: { type: string | null }) => SAVINGS_TYPES.includes((b.type ?? "").trim().toLowerCase());
/**
 * The order of the accounts in the Cash accounts and Savings tables: by Statement's Day of Month, earliest first;
 * accounts without one last. Accounts with the same day (or none) are in name order.
 */
export function sortByStatementDay<T extends { name: string; statement_day: number | null }>(accounts: T[]): T[] {
  return [...accounts].sort(
    (a, b) =>
      (a.statement_day ?? Infinity) - (b.statement_day ?? Infinity) || a.name.localeCompare(b.name) || 0
  );
}
/** Accounts with a balance of exactly 0.00 are not listed. */
export const hasBalance = (b: { balance_cents: number }) => b.balance_cents !== 0;
// The third column is narrow: its header wraps onto three lines so the table still fits in the half-width card.
const STATEMENT_CELL = { minWidth: 0, padding: "4px 6px" } as const;
/** What the Cash accounts total is expected to do: the day it first gets above zero (null: not within the forecast). */
export type PositiveForecast = { date: string | null; horizon: string };
function BalancesCard({
  title,
  empty,
  allZero,
  accounts,
  onSelect,
  positive,
}: {
  title: string;
  /** Shown when the card has no accounts at all. */
  empty: string;
  /** Shown when it has accounts, but every one has a zero balance and is hidden. */
  allZero: string;
  /** All the accounts that belong in this card; the zero-balance ones are left out of the list. */
  accounts: AccountBalance[];
  onSelect: (account: AccountBalance) => void;
  /** Cash accounts only: shown next to the Total while the total is not above zero. */
  positive?: PositiveForecast;
}) {
  const { id, open, toggle } = useSection(title);
  const balances = sortByStatementDay(accounts.filter(hasBalance));
  // The zero-balance accounts add nothing, so the total is the same with or without them.
  const total = balances.reduce((sum, b) => sum + b.balance_cents, 0);
  const cell = (cents: number, bold = false) => ({
    ...td("right", cents),
    ...(bold ? { fontWeight: "bold" as const, borderTop: "2px solid var(--text2)" } : {}),
  });
  return (
    <section aria-label={t(title)} style={{ ...cardStyle, minWidth: 0 }}>
      <SectionTitle id={id} open={open} onToggle={toggle} style={{ marginTop: 0 }}>{t(title)}</SectionTitle>
      {!open ? null : accounts.length === 0 ? (
        <p>{empty}</p>
      ) : balances.length === 0 ? (
        <p>{allZero}</p>
      ) : (
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th style={th("left")}>{t("Bank account")}</th>
              <th style={{ ...th("right"), minWidth: 0, whiteSpace: "normal" }}>{t("Current balance")}</th>
              <th style={{ ...th("right"), ...STATEMENT_CELL, fontSize: 12, whiteSpace: "normal" }}>{t("Statement's Day of Month")}</th>
            </tr>
          </thead>
          <tbody>
            {balances.map((b) => (
              <tr key={b.id}>
                <td style={{ ...td("left"), whiteSpace: "normal" }} title={b.type ?? undefined}>{b.name}</td>
                <td
                  style={cell(b.balance_cents)}
                  title={t("Initial balance {a} plus real transactions {b}", { a: fmt(b.initial_balance_cents), b: fmt(b.balance_cents - b.initial_balance_cents) })}
                >
                  <button
                    style={{ background: "none", border: "none", padding: 0, font: "inherit", color: "inherit", cursor: "pointer", textDecoration: "underline dotted" }}
                    title={t("Show and edit the last {n} transactions", { n: LAST_TRANSACTIONS })}
                    onClick={() => onSelect(b)}
                  >
                    {fmt(b.balance_cents)}
                  </button>
                </td>
                <td style={{ ...td("right"), ...STATEMENT_CELL }}>{b.statement_day ?? ""}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td style={{ ...td("left"), fontWeight: "bold", borderTop: "2px solid var(--text2)" }}>{t("Total")}</td>
              <td style={cell(total, true)}>{fmt(total)}</td>
              <td
                data-positive-on={positive?.date ?? (positive ? "none" : undefined)}
                style={{ ...td("right"), ...STATEMENT_CELL, whiteSpace: "normal", fontSize: 11, fontWeight: "normal", color: "var(--fc)", borderTop: "2px solid var(--text2)" }}
                title={
                  positive && total <= 0
                    ? t("Starting from the current total and adding the forecast payments and income dated after today (Spending - Recurring Payments and Earnings - Income (Net)) for the cash accounts, this is the first day from which the total stays above zero (a day it goes above zero and then falls back does not count). Real transactions dated in the future are not included.")
                    : undefined
                }
              >
                {positive && total <= 0 ? (positive.date ? t("Positive on {date}", { date: positive.date }) : t("Not positive within {horizon}", { horizon: positive.horizon })) : ""}
              </td>
            </tr>
          </tfoot>
        </table>
      )}
    </section>
  );
}
/** Two side-by-side tables: Cash accounts (left) and Savings (right), each with its own total. */
export function BankAccountsTable({
  balances,
  to,
  onSelect,
  positive,
}: {
  balances: AccountBalance[];
  /** Last day (YYYY-MM-DD): today. */
  to: string;
  /** Opens the account's newest transactions (editable). */
  onSelect: (account: AccountBalance) => void;
  /** When the Cash accounts total gets above zero, from the forecast. */
  positive?: PositiveForecast;
}) {
  const hidden = balances.filter((b) => !hasBalance(b)).length;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, alignItems: "start" }}>
      <BalancesCard
        title="Cash accounts"
        empty={t('No cash accounts yet. Add one with "Bank accounts".')}
        allZero={t("All cash accounts have a zero balance.")}
        accounts={balances.filter((b) => !isSavingsAccount(b))}
        onSelect={onSelect}
        positive={positive}
      />
      <BalancesCard
        title="Savings"
        empty={t("No savings accounts yet. Give an account the type Saving, Stock, Retirement or Cryptocurrency.")}
        allZero={t("All savings accounts have a zero balance.")}
        accounts={balances.filter(isSavingsAccount)}
        onSelect={onSelect}
      />
      <p style={{ gridColumn: "1 / -1", fontSize: 13, margin: 0, color: PROJECTED_LABEL }}>
        {t("Current balance is the account's initial balance plus all its real transactions through today ({to}). Transactions dated after today are not counted yet. Change an initial balance in \"Bank accounts\". Accounts of type Saving, Stock, Retirement and Cryptocurrency are listed under Savings, all others under Cash accounts. Click a balance to see the last transactions. Accounts with a zero balance are not listed{hidden}.", { to, hidden: hidden > 0 ? ` (${t("{n} hidden right now", { n: hidden })})` : "" })}
      </p>
    </div>
  );
}
