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

// One line of the list: a real transaction (can be deleted) or a forecast item (read-only).
type Line = {
  key: string;
  date: string;
  description: string;
  account: string | null;
  category: string;
  amount_cents: number;
  suspicious: boolean;
  tx: Tx | null;
};

const fmt = (cents: number) => (cents / 100).toFixed(2);
const FORECAST_BLUE = "#1d6fe0";

export function TransactionsDialog({
  detail,
  forecast,
  title,
  onClose,
  onChanged,
}: {
  detail: Detail | null;
  /**
   * Set for future months: the forecast items to show together with any real transactions
   * already dated in that month. Null for current and past months.
   */
  forecast: ForecastItem[] | null;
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

  const actual: Line[] = (txs ?? []).map((t) => ({
    key: `tx-${t.id}`,
    date: t.date,
    description: t.description,
    account: t.account,
    category: t.category,
    amount_cents: t.amount_cents,
    suspicious: !!t.suspicious,
    tx: t,
  }));
  const planned: Line[] = (forecast ?? []).map((f, i) => ({
    key: `fc-${f.date}-${f.description}-${i}`,
    date: f.date,
    description: f.description,
    account: f.account,
    category: f.category,
    amount_cents: f.amount_cents,
    suspicious: false,
    tx: null,
  }));
  // Future months list real and forecast lines together in date order (real first on the same day).
  const lines = forecast ? [...actual, ...planned].sort((a, b) => a.date.localeCompare(b.date)) : actual;
  const total = lines.reduce((sum, l) => sum + l.amount_cents, 0);
  const showCategory = !detail?.category;

  return (
    <Dialog open={detail !== null} onClose={onClose} title={title} width={760}>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {forecast && (
        <p style={{ margin: "0 0 8px", color: "#0b2a6f", fontSize: 13 }}>
          Blue rows are forecast, not actual transactions. Change Monthly payments or Income to change them.
          Black rows are real transactions dated in this month.
        </p>
      )}
      {txs === null ? (
        <p>Loading…</p>
      ) : lines.length === 0 ? (
        <p>{forecast ? "Nothing is forecast here." : "No transactions."}</p>
      ) : (
        <div style={{ maxHeight: "60vh", overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", position: "sticky", top: 0, background: "white" }}>
                <th>Date</th>
                <th>Payee</th>
                <th>Bank account</th>
                {showCategory && <th>Category</th>}
                <th style={{ textAlign: "right" }}>Amount</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.key} style={{ color: l.tx ? undefined : FORECAST_BLUE }}>
                  <td>{l.date}</td>
                  <td>
                    {l.suspicious ? "⚠ " : ""}
                    {l.description}
                  </td>
                  <td>{l.account ?? ""}</td>
                  {showCategory && <td>{l.category}</td>}
                  <td style={{ textAlign: "right", color: l.tx && l.amount_cents < 0 ? "#b00020" : undefined }}>
                    {fmt(l.amount_cents)}
                  </td>
                  <td style={{ textAlign: "right" }}>
                    {l.tx && (
                      <button onClick={() => remove(l.tx!)} aria-label={`Delete ${l.description}`}>×</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            {forecast && (
              <tfoot>
                <tr style={{ fontWeight: "bold" }}>
                  <td colSpan={showCategory ? 4 : 3} style={{ borderTop: "2px solid #333" }}>Total</td>
                  <td style={{ textAlign: "right", borderTop: "2px solid #333" }}>{fmt(total)}</td>
                  <td style={{ borderTop: "2px solid #333" }} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
        <button onClick={onClose}>Close</button>
      </div>
    </Dialog>
  );
}
