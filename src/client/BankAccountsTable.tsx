import { useEffect, useState } from "react";
import { cardStyle } from "./cardStyle";
import { Dialog } from "./Dialog";
import { PROJECTED_LABEL, fmt, td, th } from "./tableStyles";

export type AccountBalance = {
  id: number;
  name: string;
  initial_balance_cents: number;
  balance_cents: number;
};

type Tx = { id: number; date: string; amount_cents: number; description: string; category: string };
const LAST = 10;
/** The account's latest transactions dated through today: the ones its current balance is made of. */
function LastTransactionsDialog({
  account,
  to,
  onClose,
}: {
  account: AccountBalance | null;
  to: string;
  onClose: () => void;
}) {
  const [txs, setTxs] = useState<Tx[] | null>(null);
  const [error, setError] = useState("");
  const id = account?.id ?? null;
  useEffect(() => {
    if (id === null) return;
    setTxs(null);
    setError("");
    fetch(`/api/transactions?account_id=${id}&to=${to}&limit=${LAST}`)
      .then((r): Promise<Tx[]> => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
      .then(setTxs)
      .catch(() => setError("Failed to load transactions"));
  }, [id, to]);
  return (
    <Dialog open={account !== null} onClose={onClose} title={account ? `${account.name} · last ${LAST} transactions` : ""} width={700}>
      {error && <p style={{ color: "crimson", margin: "0 0 8px" }}>{error}</p>}
      {txs === null && !error ? (
        <p>Loading…</p>
      ) : txs && txs.length === 0 ? (
        <p>No transactions yet.</p>
      ) : (
        txs && (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left" }}>
                <th>Date</th>
                <th>Payee</th>
                <th>Category</th>
                <th style={{ textAlign: "right" }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {txs.map((t) => (
                <tr key={t.id}>
                  <td>{t.date}</td>
                  <td>{t.description}</td>
                  <td>{t.category}</td>
                  <td style={{ textAlign: "right", color: t.amount_cents < 0 ? "#b00020" : undefined }}>{fmt(t.amount_cents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      )}
      <p style={{ fontSize: 13, margin: "8px 0 0", color: PROJECTED_LABEL }}>
        The newest transactions dated through today. Change them from the Expenses and Income tables.
      </p>
      <div style={{ textAlign: "right", marginTop: 12 }}>
        <button onClick={onClose}>Close</button>
      </div>
    </Dialog>
  );
}
export function BankAccountsTable({
  balances,
  from,
  to,
}: {
  balances: AccountBalance[];
  /** First day (YYYY-MM-DD) whose real transactions are added to the initial balance. */
  from: string;
  /** Last day (YYYY-MM-DD): today. */
  to: string;
}) {
  const [selected, setSelected] = useState<AccountBalance | null>(null);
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
                    title={`Show the last ${LAST} transactions`}
                    onClick={() => setSelected(b)}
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
      <LastTransactionsDialog account={selected} to={to} onClose={() => setSelected(null)} />
    </section>
  );
}
