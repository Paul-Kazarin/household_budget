import {
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { isTransfer } from "./transfer";
import { AccountSelect, type Account } from "./AccountSelect";
import { dayTiming } from "./payments";
import { CategorySelect } from "./CategorySelect";
import { SubcategorySelect, type Subcategory } from "./SubcategorySelect";
import { cardStyle } from "./cardStyle";
import type { Category } from "./ImportDialogs";

export type Payment = {
  id: number;
  account_id: number;
  account: string;
  where_to: string;
  what_for: string;
  category_id: number | null;
  category: string | null;
  subcategory_id: number | null;
  subcategory: string | null;
  amount_cents: number;
  day_of_month: number;
  last_payment_date: string | null;
};

type Draft = {
  account_id: number | null;
  where_to: string;
  what_for: string;
  category_id: number | null;
  subcategory_id: number | null;
  amount: string;
  day: string;
  last: string;
};

const fmt = (cents: number) => (cents / 100).toFixed(2);
const AHEAD_BG = "#ffc0cb"; // pink: day of month is today or still ahead
const BEHIND_BG = "#c8f0c8"; // green: day of month has passed
const th: CSSProperties = {
  textAlign: "left",
  padding: "6px 4px",
  borderBottom: "1px solid #999",
  verticalAlign: "bottom",
};
// Text columns may wrap; numbers, dates and buttons stay on one line.
const td: CSSProperties = { padding: "4px 4px", borderBottom: "1px solid #eee", verticalAlign: "top" };
const tdNoWrap: CSSProperties = { ...td, whiteSpace: "nowrap" };

export function MonthlyPayments({
  accounts,
  onAccountsChanged,
  categories,
  onCategoriesChanged,
  subcategories,
  payments,
  setPayments,
  reload,
}: {
  subcategories: Subcategory[];
  payments: Payment[];
  setPayments: React.Dispatch<React.SetStateAction<Payment[]>>;
  reload: () => Promise<void> | void;
  accounts: Account[];
  onAccountsChanged: () => Promise<void> | void;
  categories: Category[];
  onCategoriesChanged: () => Promise<void> | void;
}) {
  const [error, setError] = useState("");
  const [accountId, setAccountId] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [subcategoryId, setSubcategoryId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);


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
        category_id: categoryId,
        subcategory_id: subcategoryId,
        amount_cents: Math.round(Number(f.get("amount")) * 100),
        day_of_month: Number(f.get("day")),
        last_payment_date: f.get("last") || null,
      }),
    });
    if (!res.ok) return setError("Could not add the payment. Check the fields and try again.");
    setError("");
    form.reset();
    setCategoryId(null);
    setSubcategoryId(null);
    reload();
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
      reload();
    }
  };

  const startEdit = (p: Payment) => {
    setEditingId(p.id);
    setError("");
    setDraft({
      account_id: p.account_id,
      where_to: p.where_to,
      what_for: p.what_for,
      category_id: p.category_id,
      subcategory_id: p.subcategory_id,
      amount: fmt(p.amount_cents),
      day: String(p.day_of_month),
      last: p.last_payment_date ?? "",
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
  };

  const saveEdit = async () => {
    if (editingId === null || !draft) return;
    if (draft.account_id === null) return setError("Choose where the payment comes from.");
    const res = await fetch(`/api/monthly-payments/${editingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        account_id: draft.account_id,
        where_to: draft.where_to,
        what_for: draft.what_for,
        category_id: draft.category_id,
        subcategory_id: draft.subcategory_id,
        amount_cents: Math.round(Number(draft.amount) * 100),
        day_of_month: Number(draft.day),
        last_payment_date: draft.last || null,
      }),
    });
    if (!res.ok) return setError("Could not save. Check the fields and try again.");
    setError("");
    cancelEdit();
    reload();
  };

  // Enter saves and Escape cancels while a row is being edited. Enter on a button or dropdown keeps
  // its own meaning, and events already handled by a child (e.g. the "new account" field) are skipped.
  const onEditKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (e.defaultPrevented) return;
    if (e.key === "Escape") {
      cancelEdit();
      return;
    }
    if (e.key === "Enter") {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "BUTTON" || tag === "SELECT") return;
      e.preventDefault();
      saveEdit();
    }
  };

  const remove = async (p: Payment) => {
    if (!window.confirm(`Delete the monthly payment to "${p.where_to}" (${fmt(p.amount_cents)})?`)) return;
    const res = await fetch(`/api/monthly-payments/${p.id}`, { method: "DELETE" });
    if (!res.ok) return setError("Could not delete the payment.");
    reload();
  };

  const today = new Date();
  // Payments in the Transfer category move money between your own accounts, so they are not counted.
  const total = payments.reduce((sum, p) => (isTransfer(p.category) ? sum : sum + p.amount_cents), 0);

  return (
    <section
      aria-label="Monthly payments"
      style={cardStyle}
    >
      <h2 style={{ marginTop: 0 }}>Monthly payments</h2>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th style={th}>Where from</th>
              <th style={th}>Where to</th>
              <th style={th}>What for</th>
              <th style={th}>Category</th>
              <th style={th}>Subcategory</th>
              <th style={{ ...th, textAlign: "right" }}>Amount</th>
              <th style={{ ...th, textAlign: "right" }}>Day of<br />month</th>
              <th style={th}>Last payment<br />date</th>
              <th style={th} />
            </tr>
          </thead>
          <tbody>
            {payments.length === 0 && (
              <tr>
                <td style={td} colSpan={9}>No monthly payments yet.</td>
              </tr>
            )}
            {payments.map((p) =>
              editingId === p.id && draft ? (
                <tr key={p.id} style={{ background: "#eef4ff" }} onKeyDown={onEditKeyDown}>
                  <td style={td}>
                    <AccountSelect
                      accounts={accounts}
                      value={draft.account_id}
                      onChange={(id) => setDraft({ ...draft, account_id: id })}
                      onCreated={onAccountsChanged}
                    />
                  </td>
                  <td style={td}>
                    <input
                      aria-label="Where to"
                      autoFocus
                      value={draft.where_to}
                      maxLength={200}
                      style={{ width: 90 }}
                      onChange={(e) => setDraft({ ...draft, where_to: e.target.value })}
                    />
                  </td>
                  <td style={td}>
                    <input
                      aria-label="What for"
                      value={draft.what_for}
                      maxLength={200}
                      style={{ width: 90 }}
                      onChange={(e) => setDraft({ ...draft, what_for: e.target.value })}
                    />
                  </td>
                  <td style={td}>
                    <CategorySelect
                      categories={categories}
                      value={draft.category_id}
                      onChange={(id) => setDraft({ ...draft, category_id: id, subcategory_id: null })}
                      onCreated={onCategoriesChanged}
                    />
                  </td>
                  <td style={td}>
                    <SubcategorySelect
                      subcategories={subcategories}
                      categoryId={draft.category_id}
                      value={draft.subcategory_id}
                      onChange={(id) => setDraft({ ...draft, subcategory_id: id })}
                    />
                  </td>
                  <td style={tdNoWrap}>
                    <input
                      aria-label="Amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={draft.amount}
                      style={{ width: 80, textAlign: "right" }}
                      onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                    />
                  </td>
                  <td style={tdNoWrap}>
                    <input
                      aria-label="Day of month"
                      type="number"
                      min="1"
                      max="31"
                      step="1"
                      value={draft.day}
                      style={{ width: 50, textAlign: "right" }}
                      onChange={(e) => setDraft({ ...draft, day: e.target.value })}
                    />
                  </td>
                  <td style={tdNoWrap}>
                    <input
                      aria-label="Last payment date"
                      type="date"
                      value={draft.last}
                      onChange={(e) => setDraft({ ...draft, last: e.target.value })}
                    />
                  </td>
                  <td style={tdNoWrap}>
                    <button onClick={saveEdit}>Save</button> <button onClick={cancelEdit}>Cancel</button>
                  </td>
                </tr>
              ) : (
                <tr
                  key={p.id}
                  title={editingId === null ? "Click to edit" : undefined}
                  tabIndex={0}
                  onClick={() => {
                    if (editingId === null) startEdit(p);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && e.target === e.currentTarget && editingId === null) startEdit(p);
                  }}
                  style={{
                    background: dayTiming(p.day_of_month, today) === "ahead" ? AHEAD_BG : BEHIND_BG,
                    cursor: editingId === null ? "pointer" : "default",
                  }}
                >
                  <td style={td}>{p.account}</td>
                  <td style={td}>{p.where_to}</td>
                  <td style={td}>{p.what_for}</td>
                  <td style={td}>{p.category ?? ""}</td>
                  <td style={td}>{p.subcategory ?? ""}</td>
                  <td style={{ ...tdNoWrap, textAlign: "right" }}>{fmt(p.amount_cents)}</td>
                  <td style={{ ...tdNoWrap, textAlign: "right" }}>{p.day_of_month}</td>
                  <td style={tdNoWrap}>
                    <input
                      type="date"
                      aria-label={`Last payment date for ${p.where_to}`}
                      value={p.last_payment_date ?? ""}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setLastPayment(p, e.target.value)}
                    />
                  </td>
                  <td style={tdNoWrap}>
                    <button
                      aria-label={`Delete ${p.where_to}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        remove(p);
                      }}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              )
            )}
          </tbody>
          {payments.length > 0 && (
            <tfoot>
              <tr style={{ fontWeight: "bold" }}>
                <td style={{ ...td, borderTop: "2px solid #333" }} colSpan={5}>Total per month</td>
                <td style={{ ...tdNoWrap, textAlign: "right", borderTop: "2px solid #333" }}>{fmt(total)}</td>
                <td style={{ ...td, borderTop: "2px solid #333" }} colSpan={3} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {payments.length > 0 && (
        <p style={{ fontSize: 13, margin: "8px 0 0", color: "#555" }}>
          Click a row to edit it. Enter saves, Esc cancels. The forecast uses the day of month and stops
          after the last payment date.
        </p>
      )}
      {payments.length > 0 && (
        <p style={{ fontSize: 13, margin: "8px 0 0" }}>
          <span style={{ background: AHEAD_BG, padding: "1px 6px" }}>Pink</span> = day of month is
          today or still ahead. <span style={{ background: BEHIND_BG, padding: "1px 6px" }}>Green</span>{" "}
          = day of month has passed.
        </p>
      )}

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
        <CategorySelect
          categories={categories}
          value={categoryId}
          onChange={(id) => {
            setCategoryId(id);
            setSubcategoryId(null);
          }}
          onCreated={onCategoriesChanged}
        />
        <SubcategorySelect
          subcategories={subcategories}
          categoryId={categoryId}
          value={subcategoryId}
          onChange={setSubcategoryId}
        />
        <input name="amount" type="number" step="0.01" min="0.01" placeholder="Amount" required style={{ width: 90 }} />
        <input name="day" type="number" min="1" max="31" step="1" placeholder="Day (1-31)" required style={{ width: 90 }} />
        <label>
          Last Payment <input name="last" type="date" />
        </label>
        <button>Add</button>
      </form>
    </section>
  );
}
