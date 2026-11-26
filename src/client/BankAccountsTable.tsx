import { cardStyle } from "./cardStyle";
import { PROJECTED_LABEL, fmt, td, th } from "./tableStyles";
export type AccountBalance = {
  id: number;
  name: string;
  /** Name of the account's type (Checking, Saving, ...), null when it has none. */
  type: string | null;
  initial_balance_cents: number;
  balance_cents: number;
};
export const LAST_TRANSACTIONS = 10;
/**
 * Accounts whose type is one of these go to the "Savings" table on the right. Every other account (checking,
 * credit, HELOC principal, rewards, cash, and any type you add later or none) goes to "Cash accounts".
 */
export const SAVINGS_TYPES = ["cryptocurrency", "retirement", "saving", "stock"];
export const isSavingsAccount = (b: { type: string | null }) => SAVINGS_TYPES.includes((b.type ?? "").trim().toLowerCase());
function BalancesCard({
  title,
  empty,
  balances,
  onSelect,
}: {
  title: string;
  empty: string;
  balances: AccountBalance[];
  onSelect: (account: AccountBalance) => void;
}) {
  const total = balances.reduce((sum, b) => sum + b.balance_cents, 0);
  const cell = (cents: number, bold = false) => ({
    ...td("right", cents),
    ...(bold ? { fontWeight: "bold" as const, borderTop: "2px solid #333" } : {}),
  });
  return (
    <section aria-label={title} style={{ ...cardStyle, minWidth: 0 }}>
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      {balances.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th style={th("left")}>Bank account</th>
              <th style={{ ...th("right"), whiteSpace: "normal" }}>Current balance</th>
            </tr>
          </thead>
          <tbody>
            {balances.map((b) => (
              <tr key={b.id}>
                <td style={{ ...td("left"), whiteSpace: "normal" }} title={b.type ?? undefined}>{b.name}</td>
                <td
                  style={cell(b.balance_cents)}
                  title={`Initial balance ${fmt(b.initial_balance_cents)} plus real transactions ${fmt(b.balance_cents - b.initial_balance_cents)}`}
                >
                  <button
                    style={{ background: "none", border: "none", padding: 0, font: "inherit", color: "inherit", cursor: "pointer", textDecoration: "underline dotted" }}
                    title={`Show and edit the last ${LAST_TRANSACTIONS} transactions`}
                    onClick={() => onSelect(b)}
                  >
                    {fmt(b.balance_cents)}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td style={{ ...td("left"), fontWeight: "bold", borderTop: "2px solid #333" }}>Total</td>
              <td style={cell(total, true)}>{fmt(total)}</td>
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
  from,
  to,
  onSelect,
}: {
  balances: AccountBalance[];
  /** First day (YYYY-MM-DD) whose real transactions are added to the initial balance. */
  from: string;
  /** Last day (YYYY-MM-DD): today. */
  to: string;
  /** Opens the account's newest transactions (editable). */
  onSelect: (account: AccountBalance) => void;
}) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, alignItems: "start" }}>
      {/* The User guide opens in a new browser tab. It sits above the Savings card (right column). */}
      <div />
      <div style={{ textAlign: "right", marginBottom: -8 }}>
        <a
          href="/user-guide.html"
          target="_blank"
          rel="noopener"
          title="Open the user guide in a new tab"
          style={{
            // Looks like the page's other (native) buttons.
            display: "inline-block",
            padding: "1px 8px",
            border: "1px solid #767676",
            borderRadius: 3,
            background: "#efefef",
            font: "inherit",
            fontSize: 13.3333,
            color: "#000",
            textDecoration: "none",
            cursor: "default",
          }}
        >
          User guide
        </a>
      </div>
      <BalancesCard
        title="Cash accounts"
        empty='No cash accounts yet. Add one with "Edit bank accounts".'
        balances={balances.filter((b) => !isSavingsAccount(b))}
        onSelect={onSelect}
      />
      <BalancesCard
        title="Savings"
        empty="No savings accounts yet. Give an account the type Saving, Stock, Retirement or Cryptocurrency."
        balances={balances.filter(isSavingsAccount)}
        onSelect={onSelect}
      />
      <p style={{ gridColumn: "1 / -1", fontSize: 13, margin: 0, color: PROJECTED_LABEL }}>
        Current balance is the account's initial balance plus its real transactions dated from {from} through
        today ({to}). Earlier months and transactions dated after today are not counted. Change an initial
        balance in "Edit bank accounts". Accounts of type Saving, Stock, Retirement and Cryptocurrency are listed
        under Savings, all others under Cash accounts. Click a balance to see the last transactions.
      </p>
    </div>
  );
}
