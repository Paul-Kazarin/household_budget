import { estimatedMonthlyTotalCents, monthlyEquivalentCents } from "./income";
import { isTransfer } from "./transfer";
import { CategorySelect } from "./CategorySelect";
import { SubcategorySelect, type Subcategory } from "./SubcategorySelect";
import { cardStyle } from "./cardStyle";
import { AccountSelect, type Account } from "./AccountSelect";
import type { Category } from "./ImportDialogs";
import {
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
} from "react";

export type Source = {
  id: number;
  who: string;
  where_from: string;
  frequency: string;
  amount_cents: number;
  category_id: number | null;
  category: string | null;
  subcategory_id: number | null;
  subcategory: string | null;
  start_date: string | null;
  account_id: number | null;
  account: string | null;
};

type Draft = {
  who: string;
  where_from: string;
  category_id: number | null;
  subcategory_id: number | null;
  frequency: string;
  amount: string;
  start: string;
  account_id: number | null;
};

const FREQUENCIES: { value: string; label: string }[] = [
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Every 2 weeks" },
  { value: "semimonthly", label: "Twice a month" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
];
const frequencyLabel = (v: string) => FREQUENCIES.find((f) => f.value === v)?.label ?? v;

const fmt = (cents: number) => (cents / 100).toFixed(2);
const th: CSSProperties = {
  textAlign: "left",
  padding: "6px 4px",
  borderBottom: "1px solid #999",
  verticalAlign: "bottom",
};
const td: CSSProperties = { padding: "4px 4px", borderBottom: "1px solid #eee", verticalAlign: "top" };
const tdNoWrap: CSSProperties = { ...td, whiteSpace: "nowrap" };

function FrequencySelect({
  value,
  onChange,
  name,
}: {
  value?: string;
  onChange?: (v: string) => void;
  name?: string;
}) {
  return (
    <select
      aria-label="Frequency"
      name={name}
      value={value}
      defaultValue={value === undefined ? "monthly" : undefined}
      onChange={onChange ? (e) => onChange(e.target.value) : undefined}
    >
      {FREQUENCIES.map((f) => (
        <option key={f.value} value={f.value}>{f.label}</option>
      ))}
    </select>
  );
}

export function IncomeSources({
  categories,
  onCategoriesChanged,
  subcategories,
  sources,
  reload,
  accounts,
  onAccountsChanged,
}: {
  subcategories: Subcategory[];
  accounts: Account[];
  onAccountsChanged: () => Promise<void> | void;
  sources: Source[];
  reload: () => Promise<void> | void;
  categories: Category[];
  onCategoriesChanged: () => Promise<void> | void;
}) {
  const [error, setError] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [subcategoryId, setSubcategoryId] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);


  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const res = await fetch("/api/income-sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        who: f.get("who"),
        where_from: f.get("where_from"),
        category_id: categoryId,
        subcategory_id: subcategoryId,
        frequency: f.get("frequency"),
        start_date: f.get("start") || null,
        account_id: accountId,
        amount_cents: Math.round(Number(f.get("amount")) * 100),
      }),
    });
    if (!res.ok) return setError("Could not add the income. Check the fields and try again.");
    setError("");
    form.reset();
    setCategoryId(null);
    setSubcategoryId(null);
    setAccountId(null);
    reload();
  };

  const startEdit = (s: Source) => {
    setEditingId(s.id);
    setError("");
    setDraft({
      who: s.who,
      where_from: s.where_from,
      category_id: s.category_id,
      subcategory_id: s.subcategory_id,
      frequency: s.frequency,
      amount: fmt(s.amount_cents),
      start: s.start_date ?? "",
      account_id: s.account_id,
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
  };

  const saveEdit = async () => {
    if (editingId === null || !draft) return;
    const res = await fetch(`/api/income-sources/${editingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        who: draft.who,
        where_from: draft.where_from,
        category_id: draft.category_id,
        subcategory_id: draft.subcategory_id,
        frequency: draft.frequency,
        start_date: draft.start || null,
        account_id: draft.account_id,
        amount_cents: Math.round(Number(draft.amount) * 100),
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

  const remove = async (s: Source) => {
    if (!window.confirm(`Delete the income from "${s.where_from}" for ${s.who} (${fmt(s.amount_cents)})?`)) return;
    const res = await fetch(`/api/income-sources/${s.id}`, { method: "DELETE" });
    if (!res.ok) return setError("Could not delete the income.");
    reload();
  };

  return (
    <section
      aria-label="Income"
      style={cardStyle}
    >
      <h2 style={{ marginTop: 0 }}>Income</h2>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th style={th}>Who</th>
              <th style={th}>Where from</th>
              <th style={th}>Category</th>
              <th style={th}>Subcategory</th>
              <th style={th}>Bank account</th>
              <th style={th}>Frequency</th>
              <th style={th}>Starting date</th>
              <th style={{ ...th, textAlign: "right" }}>Amount</th>
              <th style={{ ...th, textAlign: "right" }}>Per month</th>
              <th style={th} />
            </tr>
          </thead>
          <tbody>
            {sources.length === 0 && (
              <tr>
                <td style={td} colSpan={10}>No income yet.</td>
              </tr>
            )}
            {sources.map((s) =>
              editingId === s.id && draft ? (
                <tr key={s.id} style={{ background: "#eef4ff" }} onKeyDown={onEditKeyDown}>
                  <td style={td}>
                    <input
                      aria-label="Who"
                      autoFocus
                      value={draft.who}
                      maxLength={100}
                      style={{ width: 100 }}
                      onChange={(e) => setDraft({ ...draft, who: e.target.value })}
                    />
                  </td>
                  <td style={td}>
                    <input
                      aria-label="Where from"
                      value={draft.where_from}
                      maxLength={200}
                      style={{ width: 120 }}
                      onChange={(e) => setDraft({ ...draft, where_from: e.target.value })}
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
                    <AccountSelect
                      accounts={accounts}
                      value={draft.account_id}
                      onChange={(id) => setDraft({ ...draft, account_id: id })}
                      onCreated={onAccountsChanged}
                    />
                  </td>
                  <td style={tdNoWrap}>
                    <FrequencySelect value={draft.frequency} onChange={(v) => setDraft({ ...draft, frequency: v })} />
                  </td>
                  <td style={tdNoWrap}>
                    <input
                      aria-label="Starting date"
                      type="date"
                      value={draft.start}
                      onChange={(e) => setDraft({ ...draft, start: e.target.value })}
                    />
                  </td>
                  <td style={tdNoWrap}>
                    <input
                      aria-label="Amount"
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={draft.amount}
                      style={{ width: 90, textAlign: "right" }}
                      onChange={(e) => setDraft({ ...draft, amount: e.target.value })}
                    />
                  </td>
                  <td style={tdNoWrap} />
                  <td style={tdNoWrap}>
                    <button onClick={saveEdit}>Save</button> <button onClick={cancelEdit}>Cancel</button>
                  </td>
                </tr>
              ) : (
                <tr
                  key={s.id}
                  title={editingId === null ? "Click to edit" : undefined}
                  tabIndex={0}
                  onClick={() => {
                    if (editingId === null) startEdit(s);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && e.target === e.currentTarget && editingId === null) startEdit(s);
                  }}
                  style={{ cursor: editingId === null ? "pointer" : "default" }}
                >
                  <td style={td}>{s.who}</td>
                  <td style={td}>{s.where_from}</td>
                  <td style={td}>{s.category ?? ""}</td>
                  <td style={td}>{s.subcategory ?? ""}</td>
                  <td style={td}>{s.account ?? ""}</td>
                  <td style={tdNoWrap}>{frequencyLabel(s.frequency)}</td>
                  <td style={tdNoWrap}>{s.start_date ?? ""}</td>
                  <td style={{ ...tdNoWrap, textAlign: "right" }}>{fmt(s.amount_cents)}</td>
                  <td style={{ ...tdNoWrap, textAlign: "right" }}>
                    {fmt(monthlyEquivalentCents(s.amount_cents, s.frequency))}
                  </td>
                  <td style={tdNoWrap}>
                    <button
                      aria-label={`Delete ${s.where_from}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        remove(s);
                      }}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              )
            )}
          </tbody>
          {sources.length > 0 && (
            <tfoot>
              <tr style={{ fontWeight: "bold" }}>
                <td style={{ ...td, borderTop: "2px solid #333" }} colSpan={8}>Estimated monthly total</td>
                <td style={{ ...tdNoWrap, textAlign: "right", borderTop: "2px solid #333" }}>
                  {fmt(estimatedMonthlyTotalCents(sources.filter((s) => !isTransfer(s.category))))}
                </td>
                <td style={{ ...td, borderTop: "2px solid #333" }} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {sources.length > 0 && (
        <p style={{ fontSize: 13, margin: "8px 0 0", color: "#555" }}>
          Click a row to edit it. Enter saves, Esc cancels. The forecast starts on the starting date and
          repeats at the frequency. For the current month only, the schedule is also continued backwards, so
          the income expected this month can be compared with the real income.
        </p>
      )}
      {sources.some((s) => !s.start_date) && (
        <p style={{ fontSize: 13, margin: "8px 0 0", color: "#8a5a00" }}>
          {sources.filter((s) => !s.start_date).length} income source(s) have no starting date, so they
          are not in the forecast.
        </p>
      )}
      {sources.length > 0 && (
        <p style={{ fontSize: 13, margin: "8px 0 0" }}>
          Monthly equivalents: weekly × 52 ÷ 12, every 2 weeks × 26 ÷ 12, twice a month × 2,
          quarterly ÷ 3, yearly ÷ 12.
        </p>
      )}

      <h3>Add income</h3>
      <form onSubmit={add} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input name="who" placeholder="Who" required maxLength={100} />
        <input name="where_from" placeholder="Where from" required maxLength={200} />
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
        <AccountSelect
          accounts={accounts}
          value={accountId}
          onChange={setAccountId}
          onCreated={onAccountsChanged}
        />
        <FrequencySelect name="frequency" />
        <label>
          Starting date <input name="start" type="date" required />
        </label>
        <input name="amount" type="number" step="0.01" min="0.01" placeholder="Amount" required style={{ width: 90 }} />
        <button>Add</button>
      </form>
    </section>
  );
}
