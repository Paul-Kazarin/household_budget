import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from "react";
import { AccountSelect, type Account } from "./AccountSelect";

type Payment = {
  id: number;
  account_id: number;
  account: string;
  where_to: string;
  what_for: string;
  amount_cents: number;
  day_of_month: number;
  last_payment_date: string | null;
};

const fmt = (cents: number) => (cents / 100).toFixed(2);
const th: CSSProperties = {
  textAlign: "left",
  padding: "6px 6px",
  borderBottom: "1px solid #999",
  verticalAlign: "bottom",
};
// Text columns may wrap; numbers, dates and buttons stay on one line.
const td: CSSProperties = { padding: "4px 6px", borderBottom: "1px solid #eee", verticalAlign: "top" };
const tdNoWrap: CSSProperties = { ...td, whiteSpace: "nowrap" };

export function MonthlyPayments({
  accounts,
  onAccountsChanged,
}: {
  accounts: Account[];
  onAccountsChanged: () => Promise<void> | void;
}) {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [error, setError] = useState("");
  const [accountId, setAccountId] = useState<number | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/monthly-payments");
    if (!res.ok) return setError("Failed to load monthly payments");
    setPayments(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (accountId === null) return setError("Choose where the payment comes from.");
    const f = new FormData(form);
    const res = await fetch("/api/monthly-payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        account_id: accountId,
        where_to: f.get("where_to"),
        what_for: f.get("what_for"),
        amount_cents: Math.round(Number(f.get("amount")) * 100),
        day_of_month: Number(f.get("day")),
        last_payment_date: f.get("last") || null,
      }),
    });
    if (!res.ok) return setError("Could not add the payment. Check the fields and try again.");
    setError("");
    form.reset();
    load();
  };

  const setLastPayment = async (p: Payment, value: string) => {
    const next = value || null;
    setPayments((prev) => prev.map((x) => (x.id === p.id ? { ...x, last_payment_date: next } : x)));
    const res = await fetch(`/api/monthly-payments/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ last_payment_date: next }),
    });
    if (!res.ok) {
      setError("Could not save the date.");
      load();
    }
  };

  const remove = async (p: Payment) => {
    if (!window.confirm(`Delete the monthly payment to "${p.where_to}" (${fmt(p.amount_cents)})?`)) return;
    const res = await fetch(`/api/monthly-payments/${p.id}`, { method: "DELETE" });
    if (!res.ok) return setError("Could not delete the payment.");
    load();
  };

  return (
    <section>
      <h2 style={{ marginTop: 0 }}>Monthly payments</h2>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th style={th}>Where from</th>
              <th style={th}>Where to</th>
              <th style={th}>What for</th>
              <th style={{ ...th, textAlign: "right" }}>Amount</th>
              <th style={{ ...th, textAlign: "right" }}>Day of<br />month</th>
              <th style={th}>Last payment<br />date</th>
              <th style={th} />
            </tr>
          </thead>
          <tbody>
            {payments.length === 0 && (
              <tr>
                <td style={td} colSpan={7}>No monthly payments yet.</td>
              </tr>
            )}
            {payments.map((p) => (
              <tr key={p.id}>
                <td style={td}>{p.account}</td>
                <td style={td}>{p.where_to}</td>
                <td style={td}>{p.what_for}</td>
                <td style={{ ...tdNoWrap, textAlign: "right" }}>{fmt(p.amount_cents)}</td>
                <td style={{ ...tdNoWrap, textAlign: "right" }}>{p.day_of_month}</td>
                <td style={tdNoWrap}>
                  <input
                    type="date"
                    aria-label={`Last payment date for ${p.where_to}`}
                    value={p.last_payment_date ?? ""}
                    onChange={(e) => setLastPayment(p, e.target.value)}
                  />
                </td>
                <td style={tdNoWrap}>
                  <button onClick={() => remove(p)} aria-label={`Delete ${p.where_to}`}>×</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Add a monthly payment</h3>
      <form onSubmit={add} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <AccountSelect
          accounts={accounts}
          value={accountId}
          onChange={setAccountId}
          onCreated={onAccountsChanged}
        />
        <input name="where_to" placeholder="Where to" required maxLength={200} />
        <input name="what_for" placeholder="What for" maxLength={200} />
        <input name="amount" type="number" step="0.01" min="0.01" placeholder="Amount" required style={{ width: 90 }} />
        <input name="day" type="number" min="1" max="31" step="1" placeholder="Day (1-31)" required style={{ width: 90 }} />
        <label>
          Last paid <input name="last" type="date" />
        </label>
        <button>Add</button>
      </form>
    </section>
  );
}
