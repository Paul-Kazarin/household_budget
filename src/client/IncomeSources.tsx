import { estimatedMonthlyTotalCents, monthlyEquivalentCents } from "./income";
import { AHEAD_BG, BEHIND_BG, nextPaymentDate, paymentTiming, sortByNextPayment, timingBg } from "./payments";
import { isTransfer } from "./transfer";
import { FrequencySelect, frequencyLabel } from "./frequency";
import { CategorySelect } from "./CategorySelect";
import { SubcategorySelect, type Subcategory } from "./SubcategorySelect";
import { cardStyle } from "./cardStyle";
import { AccountSelect, type Account } from "./AccountSelect";
import type { Category } from "./ImportDialogs";
import { SectionTitle, useSection } from "./sections";
import {
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { t } from "./i18n";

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
  end_date: string | null;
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
  end: string;
  account_id: number | null;
};

const fmt = (cents: number) => (cents / 100).toFixed(2);
const th: CSSProperties = {
  textAlign: "left",
  padding: "6px 2px",
  fontSize: 12,
  borderBottom: "1px solid var(--line)",
  verticalAlign: "bottom",
};
const td: CSSProperties = { padding: "4px 2px", fontSize: 13, borderBottom: "1px solid var(--rowline)", verticalAlign: "top" };
const tdNoWrap: CSSProperties = { ...td, whiteSpace: "nowrap" };
// The three date columns are a little smaller so the table, now with an End Date column, still fits its card.
const tdDate: CSSProperties = { ...tdNoWrap, fontSize: 12 };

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
  const today = new Date();
  const { id: sectionKey, open, toggle } = useSection("Earnings - Income (Net)");
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);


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
      end: s.end_date ?? "",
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
        end_date: draft.end || null,
        account_id: draft.account_id,
        amount_cents: Math.round(Number(draft.amount) * 100),
      }),
    });
    if (!res.ok) return setError(t("Could not save. Check the fields and try again."));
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
    if (!window.confirm(t("Delete the income from \"{from}\" for {who} ({amount})?", { from: s.where_from, who: s.who, amount: fmt(s.amount_cents) }))) return;
    const res = await fetch(`/api/income-sources/${s.id}`, { method: "DELETE" });
    if (!res.ok) return setError(t("Could not delete the income."));
    reload();
  };

  return (
    <section
      aria-label={t("Earnings - Income (Net)")}
      style={cardStyle}
    >
      <SectionTitle id={sectionKey} open={open} onToggle={toggle} style={{ marginTop: 0 }}>{t("Earnings - Income (Net)")}</SectionTitle>
      {open && (
        <>
      {error && <p style={{ color: "var(--err)" }}>{error}</p>}
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th style={th}>{t("Payee")}</th>
              <th style={th}>{t("Source")}</th>
              <th style={th}>{t("Category")}</th>
              <th style={th}>{t("Subcategory")}</th>
              <th style={th}>{t("Bank account")}</th>
              <th style={th}>{t("Frequency")}</th>
              <th style={th}>{t("Start Date")}</th>
              <th style={th}>{t("End Date")}</th>
              <th style={th}>{t("Next payment date")}</th>
              <th style={{ ...th, textAlign: "right" }}>{t("Amount")}</th>
              <th style={{ ...th, textAlign: "right" }}>{t("Per month")}</th>
              <th style={th} />
            </tr>
          </thead>
          <tbody>
            {sources.length === 0 && (
              <tr>
                <td style={td} colSpan={12}>{t("No income yet.")}</td>
              </tr>
            )}
            {sortByNextPayment(sources, today).map((s) =>
              editingId === s.id && draft ? (
                <tr key={s.id} style={{ background: "var(--edit)" }} onKeyDown={onEditKeyDown}>
                  <td style={td}>
                    <input
                      aria-label={t("Payee")}
                      autoFocus
                      value={draft.who}
                      maxLength={100}
                      style={{ width: 100 }}
                      onChange={(e) => setDraft({ ...draft, who: e.target.value })}
                    />
                  </td>
                  <td style={td}>
                    <input
                      aria-label={t("Source")}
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
                      aria-label={t("Start Date")}
                      type="date"
                      value={draft.start}
                      onChange={(e) => setDraft({ ...draft, start: e.target.value })}
                    />
                  </td>
                  <td style={tdNoWrap}>
                    <input
                      aria-label={t("End Date")}
                      type="date"
                      value={draft.end}
                      min={draft.start || undefined}
                      onChange={(e) => setDraft({ ...draft, end: e.target.value })}
                    />
                  </td>
                  <td style={tdNoWrap} />
                  <td style={tdNoWrap}>
                    <input
                      aria-label={t("Amount")}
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
                    <button onClick={saveEdit}>{t("Save")}</button> <button onClick={cancelEdit}>{t("Cancel")}</button>
                  </td>
                </tr>
              ) : (
                <tr
                  key={s.id}
                  title={editingId === null ? t("Click to edit") : undefined}
                  tabIndex={0}
                  onClick={() => {
                    if (editingId === null) startEdit(s);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && e.target === e.currentTarget && editingId === null) startEdit(s);
                  }}
                  style={{
                    background: timingBg(paymentTiming(s, today)),
                    cursor: editingId === null ? "pointer" : "default",
                  }}
                >
                  <td style={td}>{s.who}</td>
                  <td style={td}>{s.where_from}</td>
                  <td style={td}>{s.category ?? ""}</td>
                  <td style={td}>{s.subcategory ?? ""}</td>
                  <td style={td}>{s.account ?? ""}</td>
                  <td style={td}>{frequencyLabel(s.frequency)}</td>
                  <td style={tdDate}>{s.start_date ?? ""}</td>
                  <td style={tdDate}>{s.end_date ?? ""}</td>
                  <td style={tdDate}>{nextPaymentDate(s, today) ?? ""}</td>
                  <td style={{ ...tdNoWrap, textAlign: "right" }}>{fmt(s.amount_cents)}</td>
                  <td style={{ ...tdNoWrap, textAlign: "right" }}>
                    {fmt(monthlyEquivalentCents(s.amount_cents, s.frequency))}
                  </td>
                  <td style={tdNoWrap}>
                    <button
                      aria-label={t("Delete {name}", { name: s.where_from })}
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
                <td style={{ ...td, borderTop: "2px solid var(--text2)" }} colSpan={10}>{t("Estimated monthly total")}</td>
                <td style={{ ...tdNoWrap, textAlign: "right", borderTop: "2px solid var(--text2)" }}>
                  {fmt(estimatedMonthlyTotalCents(sources.filter((s) => !isTransfer(s.category))))}
                </td>
                <td style={{ ...td, borderTop: "2px solid var(--text2)" }} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {sources.length > 0 && (
        <p style={{ fontSize: 13, margin: "8px 0 0", color: "var(--muted)" }}>
          {t("Click a row to edit it. Enter saves, Esc cancels. The forecast starts on the start date and repeats at the frequency until the end date, if there is one. Nothing is expected before the start date or after the end date.")}
        </p>
      )}
      {sources.length > 0 && (
        <p style={{ fontSize: 13, margin: "8px 0 0" }}>
          <span style={{ background: AHEAD_BG, padding: "1px 6px" }}>{t("Pink")}</span> {t("= a payday this month is today or still to come.")} <span style={{ background: BEHIND_BG, padding: "1px 6px" }}>{t("Green")}</span>{" "}
          {t("= this month's paydays have all passed. No colour = nothing is due this month.")}
        </p>
      )}
      {sources.some((s) => !s.start_date) && (
        <p style={{ fontSize: 13, margin: "8px 0 0", color: "var(--warn)" }}>
          {t("{n} income source(s) have no start date, so they are not in the forecast.", { n: sources.filter((s) => !s.start_date).length })}
        </p>
      )}
      {sources.length > 0 && (
        <p style={{ fontSize: 13, margin: "8px 0 0" }}>
          {t("Monthly equivalents: weekly × 52 ÷ 12, every 2 weeks × 26 ÷ 12, twice a month × 2, quarterly ÷ 3, twice a year ÷ 6, yearly ÷ 12, every 2 years ÷ 24, every 3 years ÷ 36.")}
        </p>
      )}

        </>
      )}
    </section>
  );
}

/**
 * The form that adds one income source: its own section, at the top of the page.
 */
export function AddIncomeSource({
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
  const { id, open, toggle } = useSection("Add income source");
  const [error, setError] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [subcategoryId, setSubcategoryId] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);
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
        end_date: f.get("end") || null,
        account_id: accountId,
        amount_cents: Math.round(Number(f.get("amount")) * 100),
      }),
    });
    if (!res.ok) return setError(t("Could not add the income. Check the fields and try again."));
    setError("");
    form.reset();
    setCategoryId(null);
    setSubcategoryId(null);
    setAccountId(null);
    reload();
  };

  return (
    <section aria-label={t("Add income source")} style={cardStyle}>
      <SectionTitle id={id} open={open} onToggle={toggle} style={{ marginTop: 0 }}>{t("Add income source")}</SectionTitle>
      {open && (
        <>
          {error && <p style={{ color: "var(--err)" }}>{error}</p>}
      <form onSubmit={add} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input name="who" placeholder={t("Payee")} required maxLength={100} />
        <input name="where_from" placeholder={t("Source")} required maxLength={200} />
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
          {t("Start Date")} <input name="start" type="date" required />
        </label>
        <label>
          {t("End Date")} <input name="end" type="date" />
        </label>
        <input name="amount" type="number" step="0.01" min="0.01" placeholder={t("Amount")} required style={{ width: 90 }} />
        <button>{t("Add")}</button>
      </form>
        </>
      )}
    </section>
  );
}
