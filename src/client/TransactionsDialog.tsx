import { useCallback, useEffect, useState } from "react";
import { Dialog } from "./Dialog";

type Tx = {
  id: number;
  date: string;
  amount_cents: number;
  description: string;
  category: string;
  account: string | null;
  suspicious: number;
};

export type Kind = "expense" | "income";
export type Detail = { category: string | null; month: string; kind: Kind };

const fmt = (cents: number) => (cents / 100).toFixed(2);

export function TransactionsDialog({
  detail,
  title,
  onClose,
  onChanged,
}: {
  detail: Detail | null;
  title: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [txs, setTxs] = useState<Tx[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!detail) return;
    const q = new URLSearchParams({ month: detail.month, kind: detail.kind });
    if (detail.category) q.set("category", detail.category);
    const res = await fetch(`/api/transactions?${q}`);
    if (!res.ok) return setError("Failed to load transactions");
    setError("");
    setTxs(await res.json());
  }, [detail]);

  useEffect(() => {
    setTxs(null);
    load();
  }, [load]);

  const remove = async (t: Tx) => {
    if (!window.confirm(`Delete "${t.description}" (${fmt(t.amount_cents)}) on ${t.date}?`)) return;
    const res = await fetch(`/api/transactions/${t.id}`, { method: "DELETE" });
    if (!res.ok) return setError("Failed to delete transaction");
    await load();
    onChanged();
  };

  return (
    <Dialog open={detail !== null} onClose={onClose} title={title} width={760}>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {txs === null ? (
        <p>Loading…</p>
      ) : txs.length === 0 ? (
        <p>No transactions.</p>
      ) : (
        <div style={{ maxHeight: "60vh", overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left" }}>
                <th>Date</th>
                <th>Payee</th>
                <th>Bank account</th>
                {!detail?.category && <th>Category</th>}
                <th style={{ textAlign: "right" }}>Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {txs.map((t) => (
                <tr key={t.id}>
                  <td>{t.date}</td>
                  <td>
                    {t.suspicious ? "⚠ " : ""}
                    {t.description}
                  </td>
                  <td>{t.account ?? ""}</td>
                  {!detail?.category && <td>{t.category}</td>}
                  <td style={{ textAlign: "right", color: t.amount_cents < 0 ? "#b00020" : undefined }}>
                    {fmt(t.amount_cents)}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    <button onClick={() => remove(t)} aria-label={`Delete ${t.description}`}>×</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
        <button onClick={onClose}>Close</button>
      </div>
    </Dialog>
  );
}
