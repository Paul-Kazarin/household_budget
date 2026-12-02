import { useCallback, useEffect, useState, type KeyboardEvent } from "react";
import { Dialog } from "./Dialog";
import type { ForecastItem } from "./forecast";
import { monthLabel } from "./tableStyles";
import { isTransfer, kindOf } from "./transfer";
import { SubcategorySelect, type Subcategory } from "./SubcategorySelect";
import { keyOf, lastDayOf, firstDayOf, type Unit } from "./period";

type Tx = {
  id: number;
  date: string;
  amount_cents: number;
  description: string;
  category_id: number | null;
  category: string;
  subcategory_id: number | null;
  subcategory: string | null;
  account_id: number | null;
  account: string | null;
  suspicious: number;
  /** Only when the list was requested with balance=1: the account balance after this transaction. */
  balance_cents?: number | null;
};

export type Kind = "expense" | "income";
/** `month` is the period's key: YYYY-MM, a day, or a week's Monday, depending on `unit` (months when omitted). */
export type Detail = {
  category: string | null;
  month: string;
  kind: Kind | null;
  unit?: Unit;
  /**
   * Set for the Bank accounts table: list this account's newest `limit` transactions dated through `to`
   * (all kinds and categories) instead of a table cell's transactions. They are editable like any other.
   */
  accountId?: number;
  to?: string;
  limit?: number;
  /** Adds the Balance column (the account's balance after each transaction). */
  showBalance?: boolean;
};
type Named = { id: number; name: string };

// One line of the list: a real transaction (editable, can be deleted) or a forecast item (read-only).
type Line = {
  key: string;
  date: string;
  description: string;
  account: string | null;
  category: string;
  subcategory: string | null;
  amount_cents: number;
  suspicious: boolean;
  balance_cents: number | null;
  tx: Tx | null;
};

type Draft = {
  date: string;
  description: string;
  account_id: number | null;
  category_id: number | null;
  subcategory_id: number | null;
  amount: string;
};

const fmt = (cents: number) => (cents / 100).toFixed(2);
const FORECAST_BLUE = "var(--fc)";

// "-12.50" -> -1250. Null when it is not a usable number.
function toCents(text: string): number | null {
  const n = Number(text);
  if (text.trim() === "" || !Number.isFinite(n) || Math.abs(n) > 1e9) return null;
  return Math.round(n * 100);
}

export function TransactionsDialog({
  detail,
  forecast,
  categories,
  subcategories,
  accounts,
  title,
  onClose,
  onChanged,
}: {
  subcategories: Subcategory[];
  detail: Detail | null;
  /**
   * Set for future months: the forecast items to show together with any real transactions
   * already dated in that month. Null for current and past months.
   */
  forecast: ForecastItem[] | null;
  categories: Named[];
  accounts: Named[];
  title: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [txs, setTxs] = useState<Tx[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  // Bank accounts dialog only: a chosen period. Empty means the default, the newest transactions through today.
  // It belongs to the `detail` it was chosen for, so opening another account always starts from the default.
  const [range, setRange] = useState<{ for: Detail | null; from: string; to: string }>({ for: null, from: "", to: "" });
  const rangeFrom = range.for === detail ? range.from : "";
  const rangeTo = range.for === detail ? range.to : "";
  const setRangeFrom = (from: string) => setRange({ for: detail, from, to: rangeTo });
  const setRangeTo = (to: string) => setRange({ for: detail, from: rangeFrom, to });
  const rangeActive = detail?.accountId !== undefined && (rangeFrom !== "" || rangeTo !== "");
  const rangeBackwards = rangeFrom !== "" && rangeTo !== "" && rangeFrom > rangeTo;

  const load = useCallback(async () => {
    if (!detail) return;
    const unit = detail.unit ?? "month";
    const q = new URLSearchParams();
    if (detail.accountId !== undefined) {
      q.set("account_id", String(detail.accountId));
      if (detail.showBalance) q.set("balance", "1");
      if (rangeFrom || rangeTo) {
        // A chosen period: every transaction in it (the server returns at most 500).
        if (rangeBackwards) {
          setTxs([]);
          return null;
        }
        if (rangeFrom) q.set("from", rangeFrom);
        if (rangeTo) q.set("to", rangeTo);
      } else {
        if (detail.to) q.set("to", detail.to);
        if (detail.limit) q.set("limit", String(detail.limit));
      }
    } else {
      if (detail.kind) q.set("kind", detail.kind);
      if (unit === "month") q.set("month", detail.month);
      else {
        q.set("from", firstDayOf(detail.month, unit));
        q.set("to", lastDayOf(detail.month, unit));
      }
      if (detail.category) q.set("category", detail.category);
    }
    const res = await fetch(`/api/transactions?${q}`);
    if (!res.ok) {
      setError("Failed to load transactions");
      return null;
    }
    setError("");
    const list: Tx[] = await res.json();
    setTxs(list);
    return list;
  }, [detail, rangeFrom, rangeTo, rangeBackwards]);

  useEffect(() => {
    setTxs(null);
    setEditingId(null);
    setDraft(null);
    setNotice("");
    load();
  }, [load]);

  const remove = async (t: Tx) => {
    if (!window.confirm(`Delete "${t.description}" (${fmt(t.amount_cents)}) on ${t.date}?`)) return;
    const res = await fetch(`/api/transactions/${t.id}`, { method: "DELETE" });
    if (!res.ok) return setError("Failed to delete transaction");
    if (editingId === t.id) cancelEdit();
    setNotice("");
    await load();
    onChanged();
  };

  const startEdit = (t: Tx) => {
    setEditingId(t.id);
    setNotice("");
    setError("");
    setDraft({
      date: t.date,
      description: t.description,
      account_id: t.account_id,
      category_id: t.category_id,
      subcategory_id: t.subcategory_id,
      amount: fmt(t.amount_cents),
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
    setError("");
  };

  const saveEdit = async () => {
    const original = txs?.find((t) => t.id === editingId);
    if (!original || !draft || !detail) return;
    const amount = toCents(draft.amount);
    if (amount === null) return setError("Enter a valid amount.");
    if (!draft.date) return setError("Choose a date.");
    if (draft.account_id === null) return setError("Choose a bank account.");

    // Send only what changed.
    const changes: Record<string, unknown> = {};
    if (draft.date !== original.date) changes.date = draft.date;
    if (amount !== original.amount_cents) changes.amount_cents = amount;
    if (draft.description.trim() !== original.description) changes.description = draft.description.trim();
    if (draft.category_id !== original.category_id) changes.category_id = draft.category_id;
    if (draft.subcategory_id !== original.subcategory_id) changes.subcategory_id = draft.subcategory_id;
    if (draft.account_id !== original.account_id) changes.account_id = draft.account_id;
    if (Object.keys(changes).length === 0) return cancelEdit();

    const res = await fetch(`/api/transactions/${original.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      return setError(body?.error ? `${body.error}.` : "Could not save the transaction.");
    }

    // The change can move the transaction to another month, category or kind, out of this cell.
    const newCategory = categories.find((c) => c.id === draft.category_id)?.name ?? "Uncategorized";
    const newKind: Kind = kindOf(amount, newCategory);
    const stays =
      detail.accountId !== undefined
        ? null // decided after reloading: it may also drop out of the newest ones
        : keyOf(draft.date, detail.unit ?? "month") === detail.month &&
          newKind === detail.kind &&
          (detail.category === null || detail.category === newCategory);
    if (stays === null) {
      cancelEdit();
      const list = await load();
      setNotice(
        list && !list.some((t) => t.id === original.id)
          ? rangeActive
            ? "Saved. It is no longer listed here (another account or outside the chosen period)."
            : "Saved. It is no longer listed here (another account, dated after today, or not among the newest)."
          : ""
      );
      onChanged();
      return;
    }
    setNotice(
      stays
        ? ""
        : `Saved. It now belongs to ${newKind === "expense" ? "Expenses" : "Income"} · ${newCategory} · ${monthLabel(
            keyOf(draft.date, detail.unit ?? "month"),
            detail.unit ?? "month"
          )}, so it is no longer listed here.`
    );
    cancelEdit();
    await load();
    onChanged();
  };

  // Enter saves and Escape cancels the edit. Escape is kept from closing the whole dialog, and Enter
  // inside a dropdown keeps its own meaning.
  const onEditKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cancelEdit();
    } else if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
      e.preventDefault();
      saveEdit();
    }
  };

  // The Expenses and Income totals leave out Transfers, so the list behind a total does too.
  const hide = (category: string) => detail?.accountId === undefined && detail?.category === null && isTransfer(category);
  const actual: Line[] = (txs ?? []).filter((t) => !hide(t.category)).map((t) => ({
    key: `tx-${t.id}`,
    date: t.date,
    description: t.description,
    account: t.account,
    category: t.category,
    subcategory: t.subcategory,
    amount_cents: t.amount_cents,
    suspicious: !!t.suspicious,
    balance_cents: t.balance_cents ?? null,
    tx: t,
  }));
  const planned: Line[] = (forecast ?? []).filter((f) => !hide(f.category)).map((f, i) => ({
    key: `fc-${f.date}-${f.description}-${i}`,
    date: f.date,
    description: f.description,
    account: f.account,
    category: f.category,
    subcategory: f.subcategory ?? null,
    amount_cents: f.amount_cents,
    suspicious: false,
    balance_cents: null,
    tx: null,
  }));
  // Future months list real and forecast lines together in date order (real first on the same day).
  const lines = forecast ? [...actual, ...planned].sort((a, b) => a.date.localeCompare(b.date)) : actual;
  const total = lines.reduce((sum, l) => sum + l.amount_cents, 0);
  const hasReal = actual.length > 0;
  const showBalance = detail?.accountId !== undefined && detail.showBalance === true;

  return (
    <Dialog
      open={detail !== null}
      onClose={onClose}
      title={detail?.accountId !== undefined ? `${title} · ${rangeActive ? "transactions" : `last ${detail.limit} transactions`}` : title}
      width={1200}
    >
      {detail?.accountId !== undefined && (
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", margin: "0 0 10px" }}>
          <label>
            From <input type="date" aria-label="From date" value={rangeFrom} max={rangeTo || undefined} onChange={(e) => setRangeFrom(e.target.value)} />
          </label>
          <label>
            To <input type="date" aria-label="To date" value={rangeTo} min={rangeFrom || undefined} onChange={(e) => setRangeTo(e.target.value)} />
          </label>
          {rangeActive && (
            <button
              onClick={() => setRange({ for: detail, from: "", to: "" })}
            >
              Show last {detail.limit}
            </button>
          )}
          {rangeBackwards && <span style={{ color: "var(--err)" }}>The start date is after the end date.</span>}
        </div>
      )}
      {error && <p style={{ color: "var(--err)", margin: "0 0 8px" }}>{error}</p>}
      {notice && <p style={{ background: "var(--notice)", padding: 8, margin: "0 0 8px" }}>{notice}</p>}
      {forecast && (
        <p style={{ margin: "0 0 8px", color: "var(--fclabel)", fontSize: 13 }}>
          Blue rows are forecast, not actual transactions. Change Spending - Recurring Payments or Earnings - Income (Net) to change them.
          Black rows are real transactions dated in this period.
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
              <tr style={{ textAlign: "left", position: "sticky", top: 0, background: "var(--card)" }}>
                <th>Date</th>
                <th>Payee</th>
                <th>Bank account</th>
                <th>Category</th>
                <th>Subcategory</th>
                <th style={{ textAlign: "right" }}>Amount</th>
                {showBalance && <th style={{ textAlign: "right" }}>Balance</th>}
                <th />
              </tr>
            </thead>
            <tbody>
              {lines.map((l) =>
                l.tx && editingId === l.tx.id && draft ? (
                  <tr key={l.key} style={{ background: "var(--edit)" }} onKeyDown={onEditKeyDown}>
                    <td>
                      <input
                        aria-label="Date"
                        type="date"
                        autoFocus
                        value={draft.date}
                        onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Payee"
                        value={draft.description}
                        maxLength={500}
                        style={{ width: "100%", boxSizing: "border-box", minWidth: 110 }}
                        onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                      />
                    </td>
                    <td>
                      <select
                        aria-label="Bank account"
                        value={draft.account_id ?? ""}
                        onChange={(e) =>
                          setDraft({ ...draft, account_id: e.target.value ? Number(e.target.value) : null })
                        }
                      >
                        {draft.account_id === null && <option value="">Select bank account</option>}
                        {accounts.map((a) => (
                          <option key={a.id} value={a.id}>{a.name}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        aria-label="Category"
                        value={draft.category_id ?? ""}
                        onChange={(e) =>
                          setDraft({ ...draft, category_id: e.target.value ? Number(e.target.value) : null, subcategory_id: null })
                        }
                      >
                        <option value="">Uncategorized</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <SubcategorySelect
                        subcategories={subcategories}
                        categoryId={draft.category_id}
                        value={draft.subcategory_id}
                        onChange={(id) => setDraft({ ...draft, subcategory_id: id })}
                      />
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <input
                        aria-label="Amount"
                        type="number"
                        step="0.01"
                        value={draft.amount}
                        style={{ width: 100, textAlign: "right" }}
                        onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                      />
                    </td>
                    {showBalance && <td />}
                    <td style={{ textAlign: "right", whiteSpace: "nowrap", position: "sticky", right: 0, background: "var(--edit)", boxShadow: "-8px 0 8px -8px rgba(0,0,0,0.35)" }}>
                      <button onClick={saveEdit}>Save</button> <button onClick={cancelEdit}>Cancel</button>
                    </td>
                  </tr>
                ) : (
                  <tr
                    key={l.key}
                    style={{ color: l.tx ? undefined : FORECAST_BLUE, cursor: l.tx && editingId === null ? "pointer" : "default" }}
                    title={l.tx && editingId === null ? "Click to edit" : undefined}
                    tabIndex={l.tx ? 0 : undefined}
                    onClick={() => {
                      if (l.tx && editingId === null) startEdit(l.tx);
                    }}
                    onKeyDown={(e) => {
                      if (l.tx && e.key === "Enter" && e.target === e.currentTarget && editingId === null) startEdit(l.tx);
                    }}
                  >
                    <td>{l.date}</td>
                    <td>
                      {l.suspicious ? "⚠ " : ""}
                      {l.description}
                    </td>
                    <td>{l.account ?? ""}</td>
                    <td>{l.category}</td>
                    <td>{l.subcategory ?? ""}</td>
                    <td style={{ textAlign: "right", color: l.tx && l.amount_cents < 0 ? "var(--neg)" : undefined }}>
                      {fmt(l.amount_cents)}
                    </td>
                    {showBalance && (
                      <td style={{ textAlign: "right", whiteSpace: "nowrap", color: l.balance_cents !== null && l.balance_cents < 0 ? "var(--neg)" : undefined }}>
                        {l.balance_cents === null ? "" : fmt(l.balance_cents)}
                      </td>
                    )}
                    <td style={{ textAlign: "right" }}>
                      {l.tx && (
                        <button
                          aria-label={`Delete ${l.description}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            remove(l.tx!);
                          }}
                        >
                          ×
                        </button>
                      )}
                    </td>
                  </tr>
                )
              )}
            </tbody>
            {forecast && (
              <tfoot>
                <tr style={{ fontWeight: "bold" }}>
                  <td colSpan={5} style={{ borderTop: "2px solid var(--text2)" }}>Total</td>
                  <td style={{ textAlign: "right", borderTop: "2px solid var(--text2)" }}>{fmt(total)}</td>
                  <td style={{ borderTop: "2px solid var(--text2)" }} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {rangeActive && txs !== null && !rangeBackwards && (
        <p style={{ fontSize: 13, color: "var(--muted)", margin: "8px 0 0" }}>
          {txs.length} transaction{txs.length === 1 ? "" : "s"} in the chosen period, net {fmt(txs.reduce((sum, t) => sum + t.amount_cents, 0))}.
          {txs.length >= 500 ? " Only the newest 500 are listed: narrow the period to see the rest." : ""}
        </p>
      )}
      {hasReal && (
        <p style={{ fontSize: 13, color: "var(--muted)", margin: "8px 0 0" }}>
          Click a transaction to edit it. Enter saves, Esc cancels.
        </p>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
        <button onClick={onClose}>Close</button>
      </div>
    </Dialog>
  );
}
