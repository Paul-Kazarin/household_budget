import {
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { isTransfer } from "./transfer";
import { AccountSelect, type Account } from "./AccountSelect";
import { paymentTiming } from "./payments";
import { FrequencySelect, frequencyLabel } from "./frequency";
import { monthlyEquivalentCents } from "./income";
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
  /** weekly, biweekly, semimonthly, monthly, quarterly or yearly */
  frequency: string;
  /** First payment; every later payment follows from it. */
  start_date: string | null;
  /** Last possible payment (inclusive); none means it keeps going. */
  end_date: string | null;
};

type Draft = {
  account_id: number | null;
  where_to: string;
  what_for: string;
  category_id: number | null;
  subcategory_id: number | null;
  amount: string;
  frequency: string;
  start: string;
  end: string;
};

const fmt = (cents: number) => (cents / 100).toFixed(2);
const AHEAD_BG = "#ffc0cb"; // pink: a payment this month is today or still to come
const BEHIND_BG = "#c8f0c8"; // green: this month's payments have all passed
const th: CSSProperties = {
  textAlign: "left",
  padding: "6px 3px",
  borderBottom: "1px solid #999",
  verticalAlign: "bottom",
};
// Text columns may wrap; numbers, dates and buttons stay on one line.
const td: CSSProperties = { padding: "4px 3px", borderBottom: "1px solid #eee", verticalAlign: "top" };
const tdNoWrap: CSSProperties = { ...td, whiteSpace: "nowrap" };

const timingBg = (t: "ahead" | "behind" | "none") => (t === "ahead" ? AHEAD_BG : t === "behind" ? BEHIND_BG : undefined);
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
        frequency: f.get("frequency"),
        start_date: f.get("start"),
        end_date: f.get("end") || null,
      }),
    });
    if (!res.ok) return setError("Could not add the payment. Check the fields and try again.");
    setError("");
    form.reset();
    setCategoryId(null);
    setSubcategoryId(null);
    reload();
  };

  // The end date can be changed right in the table row.
  const setEndDate = async (p: Payment, value: string) => {
    const next = value || null;
    if (next && p.start_date && next < p.start_date) {
      setError("The end date is before the start date.");
      return;
    }
    setPayments((prev) => prev.map((x) => (x.id === p.id ? { ...x, end_date: next } : x)));
    const res = await fetch(`/api/monthly-payments/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ end_date: next }),
    });
    if (!res.ok) {
      setError("Could not save the date.");
      reload();
    } else {
      setError("");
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
      frequency: p.frequency,
      start: p.start_date ?? "",
      end: p.end_date ?? "",
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
  };

  const saveEdit = async () => {
    if (editingId === null || !draft) return;
    if (draft.account_id === null) return setError("Choose where the payment comes from.");
    if (!draft.start) return setError("Choose the start date.");
    if (draft.end && draft.end < draft.start) return setError("The end date is before the start date.");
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
        frequency: draft.frequency,
        start_date: draft.start,
        end_date: draft.end || null,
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
  // Payments in the Transfer category move money between your own accounts, so they are not counted. Every
  // payment counts by its monthly equivalent (a weekly one is x 52 / 12, as in the Income table).
  const total = payments.reduce(
    (sum, p) => (isTransfer(p.category) ? sum : sum + monthlyEquivalentCents(p.amount_cents, p.frequency)),
    0
  );

  return (
    <section
      aria-label="Spending - Recurring Payments"
      style={cardStyle}
    >
      <h2 style={{ marginTop: 0 }}>Spending - Recurring Payments</h2>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 14 }}>
          <thead>
            <tr>
              <th style={th}>Where from</th>
              <th style={th}>Where to</th>
              <th style={th}>What for</th>
              <th style={th}>Category</th>
              <th style={th}>Sub&shy;category</th>
              <th style={th}>Frequency</th>
              <th style={th}>Start date</th>
              <th style={th}>End date</th>
              <th style={{ ...th, textAlign: "right" }}>Amount</th>
              <th style={{ ...th, textAlign: "right" }}>Per month</th>
              <th style={th} />
            </tr>
          </thead>
          <tbody>
            {payments.length === 0 && (
              <tr>
                <td style={td} colSpan={11}>No monthly payments yet.</td>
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
                      style={{ width: 70 }}
                      onChange={(e) => setDraft({ ...draft, where_to: e.target.value })}
                    />
                  </td>
                  <td style={td}>
                    <input
                      aria-label="What for"
                      value={draft.what_for}
                      maxLength={200}
                      style={{ width: 70 }}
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
                  <td style={td}>
                    <FrequencySelect value={draft.frequency} onChange={(v) => setDraft({ ...draft, frequency: v })} />
                  </td>
                  <td style={tdNoWrap}>
                    <input
                      aria-label="Start date"
                      type="date"
                      style={{ fontSize: 12, width: 104 }}
                      value={draft.start}
                      onChange={(e) => setDraft({ ...draft, start: e.target.value })}
                    />
                  </td>
                  <td style={tdNoWrap}>
                    <input
                      aria-label="End date"
                      type="date"
                      style={{ fontSize: 12, width: 104 }}
                      value={draft.end}
                      min={draft.start || undefined}
                      onChange={(e) => setDraft({ ...draft, end: e.target.value })}
                    />
                  </td>
                  <td style={tdNoWrap}>
                    <input
                      aria-label="Amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={draft.amount}
                      style={{ width: 70, textAlign: "right" }}
                      onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                    />
                  </td>
                  <td style={tdNoWrap} />
                  {/* Stays at the right edge while the wide row is scrolled, so Save and Cancel are always in reach. */}
                  <td
                    style={{
                      ...tdNoWrap,
                      position: "sticky",
                      right: 0,
                      background: "#eef4ff",
                      boxShadow: "-8px 0 8px -8px rgba(0,0,0,0.35)",
                    }}
                  >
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
                    background: timingBg(paymentTiming(p, today)),
                    cursor: editingId === null ? "pointer" : "default",
                  }}
                >
                  <td style={td}>{p.account}</td>
                  <td style={td}>{p.where_to}</td>
                  <td style={td}>{p.what_for}</td>
                  <td style={td}>{p.category ?? ""}</td>
                  <td style={td}>{p.subcategory ?? ""}</td>
                  <td style={td}>{frequencyLabel(p.frequency)}</td>
                  <td style={tdNoWrap}>{p.start_date ?? ""}</td>
                  <td style={tdNoWrap}>
                    <input
                      type="date"
                      aria-label={`End date for ${p.where_to}`}
                      style={{ fontSize: 12, width: 96 }}
                      value={p.end_date ?? ""}
                      min={p.start_date ?? undefined}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setEndDate(p, e.target.value)}
                    />
                  </td>
                  <td style={{ ...tdNoWrap, textAlign: "right" }}>{fmt(p.amount_cents)}</td>
                  <td style={{ ...tdNoWrap, textAlign: "right" }}>
                    {fmt(monthlyEquivalentCents(p.amount_cents, p.frequency))}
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
                <td style={{ ...td, borderTop: "2px solid #333" }} colSpan={9}>Total per month</td>
                <td style={{ ...tdNoWrap, textAlign: "right", borderTop: "2px solid #333" }}>{fmt(total)}</td>
                <td style={{ ...td, borderTop: "2px solid #333" }} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {payments.length > 0 && (
        <p style={{ fontSize: 13, margin: "8px 0 0", color: "#555" }}>
          Click a row to edit it. Enter saves, Esc cancels. The forecast starts on the start date, repeats at the
          frequency, and stops after the end date (change it right in the row). Per month is the monthly equivalent:
          weekly × 52 ÷ 12, every 2 weeks × 26 ÷ 12, twice a month × 2, quarterly ÷ 3, twice a year ÷ 6, yearly ÷ 12,
          every 2 years ÷ 24, every 3 years ÷ 36.
        </p>
      )}
      {payments.length > 0 && (
        <p style={{ fontSize: 13, margin: "8px 0 0" }}>
          <span style={{ background: AHEAD_BG, padding: "1px 6px" }}>Pink</span> = a payment this month is
          today or still to come. <span style={{ background: BEHIND_BG, padding: "1px 6px" }}>Green</span>{" "}
          = this month's payments have all passed. No colour = nothing is due this month.
        </p>
      )}

      <h3>Add a recurring payment</h3>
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
        <FrequencySelect name="frequency" />
        <label>
          Start date <input name="start" type="date" required />
        </label>
        <label>
          End date <input name="end" type="date" />
        </label>
        <button>Add</button>
      </form>
    </section>
  );
}
