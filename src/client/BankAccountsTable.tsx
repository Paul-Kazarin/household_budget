import { cardStyle } from "./cardStyle";
import { PROJECTED_LABEL, fmt, td, th } from "./tableStyles";

export type AccountBalance = {
  id: number;
  name: string;
  initial_balance_cents: number;
  balance_cents: number;
};

export const LAST_TRANSACTIONS = 10;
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
  const total = balances.reduce((sum, b) => sum + b.balance_cents, 0);
  const cell = (cents: number, bold = false) => ({
    ...td("right", cents),
    ...(bold ? { fontWeight: "bold" as const, borderTop: "2px solid #333" } : {}),
  });

  return (
    <section aria-label="Bank accounts" style={cardStyle}>
      <h2 style={{ marginTop: 0 }}>Bank accounts</h2>
      {balances.length === 0 ? (
        <p>No bank accounts yet. Add one with "Edit bank accounts".</p>
      ) : (
        <table style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={{ ...th("left"), paddingRight: 32 }}>Bank account</th>
              <th style={th("right")}>Current balance</th>
            </tr>
          </thead>
          <tbody>
            {balances.map((b) => (
              <tr key={b.id}>
                <td style={{ ...td("left"), paddingRight: 32 }}>{b.name}</td>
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
              <td style={{ ...td("left"), paddingRight: 32, fontWeight: "bold", borderTop: "2px solid #333" }}>Total</td>
              <td style={cell(total, true)}>{fmt(total)}</td>
            </tr>
          </tfoot>
        </table>
      )}
      <p style={{ fontSize: 13, margin: "8px 0 0", color: PROJECTED_LABEL }}>
        Current balance is the account's initial balance plus its real transactions dated from {from} through
        today ({to}). Earlier months and transactions dated after today are not counted. Change an initial
        balance in "Edit bank accounts".
      </p>
    </section>
  );
}
