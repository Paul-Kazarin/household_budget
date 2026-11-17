import { useEffect, useState, type FormEvent } from "react";

type Tx = {
  id: number;
  date: string;
  amount_cents: number;
  description: string;
  category: string | null;
};

const fmt = (cents: number) => (cents / 100).toFixed(2);

export function App() {
  const [txs, setTxs] = useState<Tx[]>([]);
  const [error, setError] = useState("");

  const load = async () => {
    const res = await fetch("/api/transactions");
    if (!res.ok) return setError("Failed to load transactions");
    setTxs(await res.json());
  };

  useEffect(() => {
    load();
  }, []);

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const res = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: f.get("date"),
        amount_cents: Math.round(Number(f.get("amount")) * 100),
        description: f.get("description"),
      }),
    });
    if (!res.ok) return setError("Failed to add transaction");
    setError("");
    form.reset();
    load();
  };

  const remove = async (id: number) => {
    await fetch(`/api/transactions/${id}`, { method: "DELETE" });
    load();
  };

  const balance = txs.reduce((s, t) => s + t.amount_cents, 0);

  return (
    <main style={{ maxWidth: 640, margin: "2rem auto", fontFamily: "sans-serif" }}>
      <h1>Personal Budget</h1>
      <p>Balance: <strong>{fmt(balance)}</strong></p>
      <form onSubmit={add} style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <input name="date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
        <input name="amount" type="number" step="0.01" required placeholder="-12.50" />
        <input name="description" placeholder="Description" style={{ flex: 1 }} />
        <button>Add</button>
      </form>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <ul style={{ padding: 0, listStyle: "none" }}>
        {txs.map((t) => (
          <li key={t.id} style={{ display: "flex", gap: 12, padding: "4px 0" }}>
            <span>{t.date}</span>
            <span style={{ flex: 1 }}>{t.description}</span>
            <span>{fmt(t.amount_cents)}</span>
            <button onClick={() => remove(t.id)}>×</button>
          </li>
        ))}
      </ul>
    </main>
  );
}
