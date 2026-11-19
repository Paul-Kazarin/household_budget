import { useCallback, useEffect, useState } from "react";
import { Dialog } from "./Dialog";
import type { ForecastItem } from "./forecast";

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
  forecast,
  title,
  onClose,
  onChanged,
}: {
  detail: Detail | null;
  /** When set, the dialog lists these forecast items instead of loading real transactions. */
  forecast: ForecastItem[] | null;
  title: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [txs, setTxs] = useState<Tx[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!detail || forecast) return;
    const q = new URLSearchParams({ month: detail.month, kind: detail.kind });
    if (detail.category) q.set("category", detail.category);
    const res = await fetch(`/api/transactions?${q}`);
    if (!res.ok) return setError("Failed to load transactions");
    setError("");
    setTxs(await res.json());
  }, [detail, forecast]);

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
      {forecast ? (
        <ForecastList items={forecast} showCategory={!detail?.category} />
      ) : txs === null ? (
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

// Forecast details: read-only, with a total so the list can be checked against the table cell.
function ForecastList({ items, showCategory }: { items: ForecastItem[]; showCategory: boolean }) {
  if (items.length === 0) return <p>Nothing is forecast here.</p>;
  const total = items.reduce((sum, t) => sum + t.amount_cents, 0);
  const blue = "#1d6fe0";
  return (
    <>
      <p style={{ margin: "0 0 8px", color: "#0b2a6f", fontSize: 13 }}>
        Forecast, not actual transactions. Change Monthly payments or Income to change it.
      </p>
      <div style={{ maxHeight: "55vh", overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left", position: "sticky", top: 0, background: "white" }}>
              <th>Date</th>
              <th>Payee</th>
              <th>Bank account</th>
              {showCategory && <th>Category</th>}
              <th style={{ textAlign: "right" }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {items.map((t, i) => (
              <tr key={`${t.date}-${t.description}-${i}`} style={{ color: blue }}>
                <td>{t.date}</td>
                <td>{t.description}</td>
                <td>{t.account ?? ""}</td>
                {showCategory && <td>{t.category}</td>}
                <td style={{ textAlign: "right" }}>{fmt(t.amount_cents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ fontWeight: "bold", color: blue }}>
              <td colSpan={showCategory ? 4 : 3} style={{ borderTop: "2px solid #333" }}>Total</td>
              <td style={{ textAlign: "right", borderTop: "2px solid #333" }}>{fmt(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
