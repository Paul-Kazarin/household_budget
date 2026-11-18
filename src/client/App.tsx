import { useEffect, useState, type FormEvent } from "react";
import { type ImportRow } from "./csv";
import { AccountSelect, type Account } from "./AccountSelect";
import { MonthlyPayments } from "./MonthlyPayments";
import { IncomeSources } from "./IncomeSources";
import { TransactionsDialog, type Detail, type Kind } from "./TransactionsDialog";
import { SummaryTable, monthLabel, type SummaryRow } from "./SummaryTable";
import { ReviewDialog, UploadDialog, type Category, type ImportResult } from "./ImportDialogs";

const fmt = (cents: number) => (cents / 100).toFixed(2);

type Balance = { id: number; name: string; total_cents: number };

export function App() {
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [balances, setBalances] = useState<Balance[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [manualAccountId, setManualAccountId] = useState<number | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [stage, setStage] = useState<"closed" | "upload" | "review">("closed");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);

  const load = async () => {
    const [sum, bal] = await Promise.all([fetch("/api/summary"), fetch("/api/balances")]);
    if (!sum.ok || !bal.ok) return setError("Failed to load data");
    setSummary(await sum.json());
    setBalances(await bal.json());
  };

  const loadAccounts = async () => {
    const res = await fetch("/api/accounts");
    if (res.ok) setAccounts(await res.json());
  };

  const loadCategories = async () => {
    const res = await fetch("/api/categories");
    if (res.ok) setCategories(await res.json());
  };

  useEffect(() => {
    load();
    loadCategories();
    loadAccounts();
  }, []);

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (manualAccountId === null) return setError("Choose a bank account.");
    const f = new FormData(form);
    const res = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: f.get("date"),
        amount_cents: Math.round(Number(f.get("amount")) * 100),
        description: f.get("description"),
        category_id: f.get("category_id") ? Number(f.get("category_id")) : null,
        account_id: manualAccountId,
      }),
    });
    if (!res.ok) return setError("Failed to add transaction");
    setError("");
    form.reset();
    load();
  };

  const closeImport = () => {
    setStage("closed");
    setRows([]);
    setWarnings([]);
  };

  const imported = (r: ImportResult) => {
    closeImport();
    const parts = [`Imported ${r.imported} transactions.`];
    if (r.skipped_duplicates) parts.push(`Skipped ${r.skipped_duplicates} already imported.`);
    if (r.suspicious) {
      parts.push(
        r.email_sent
          ? `Emailed ${r.suspicious} suspicious transactions.`
          : `${r.suspicious} suspicious transactions were saved and flagged, but the email was not sent (${r.email_note}).`
      );
    }
    setNotice(parts.join(" "));
    load();
  };

  const months = [...new Set(summary.map((r) => r.month))].sort();
  const detailTitle = detail
    ? `${detail.kind === "expense" ? "Expenses" : "Income"} · ${detail.category ?? "All categories"} · ${monthLabel(detail.month)}`
    : "";
  const select = (kind: Kind) => (category: string | null, month: string) =>
    setDetail({ category, month, kind });
  const balance = balances.reduce((sum, b) => sum + b.total_cents, 0);

  return (
    <main
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        minHeight: "100vh",
        fontFamily: "sans-serif",
      }}
    >
      {/* minWidth 0 lets wide tables scroll inside the half instead of stretching it */}
      <div style={{ minWidth: 0, padding: "1.5rem", borderRight: "1px solid #ccc" }}>
      <h1 style={{ marginTop: 0 }}>Personal Budget</h1>
      <section style={{ marginBottom: 16 }}>
        <h2>Balance</h2>
        <table style={{ borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: "4px 16px 4px 0", borderBottom: "1px solid #999" }}>Bank account</th>
              <th style={{ textAlign: "right", padding: "4px 0 4px 16px", borderBottom: "1px solid #999" }}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {balances.map((b) => (
              <tr key={b.id}>
                <td style={{ padding: "4px 16px 4px 0" }}>{b.name}</td>
                <td style={{ padding: "4px 0 4px 16px", textAlign: "right", color: b.total_cents < 0 ? "#b00020" : undefined }}>
                  {fmt(b.total_cents)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ fontWeight: "bold", borderTop: "2px solid #333" }}>
              <td style={{ padding: "4px 16px 4px 0" }}>Total</td>
              <td style={{ padding: "4px 0 4px 16px", textAlign: "right", color: balance < 0 ? "#b00020" : undefined }}>
                {fmt(balance)}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>
      <div style={{ marginBottom: 16 }}>
        <button onClick={() => setStage("upload")}>Import transactions</button>
      </div>
      <form onSubmit={add} style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        <AccountSelect
          accounts={accounts}
          value={manualAccountId}
          onChange={setManualAccountId}
          onCreated={loadAccounts}
        />
        <input name="date" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
        <input name="amount" type="number" step="0.01" required placeholder="-12.50" />
        <input name="description" placeholder="Description" style={{ flex: 1 }} />
        <select name="category_id" defaultValue="">
          <option value="">Uncategorized</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button>Add</button>
      </form>
      {notice && <p style={{ background: "#eef7ee", padding: 8 }}>{notice}</p>}
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <SummaryTable
        title="Expenses"
        rows={summary.filter((r) => r.kind === "expense")}
        months={months}
        onSelect={select("expense")}
      />
      <SummaryTable
        title="Income"
        rows={summary.filter((r) => r.kind === "income")}
        months={months}
        onSelect={select("income")}
      />

      </div>
      <div style={{ minWidth: 0, padding: "1.5rem" }}>
        <MonthlyPayments
          accounts={accounts}
          onAccountsChanged={loadAccounts}
          categories={categories}
          onCategoriesChanged={loadCategories}
        />
        <IncomeSources categories={categories} onCategoriesChanged={loadCategories} />
      </div>

      <TransactionsDialog
        detail={detail}
        title={detailTitle}
        onClose={() => setDetail(null)}
        onChanged={load}
      />
      <UploadDialog
        open={stage === "upload"}
        accounts={accounts}
        onAccountsChanged={loadAccounts}
        onClose={closeImport}
        onParsed={(r, w) => {
          setRows(r);
          setWarnings(w);
          setStage("review");
        }}
      />
      <ReviewDialog
        open={stage === "review"}
        warnings={warnings}
        rows={rows}
        categories={categories}
        onChange={setRows}
        onCategoriesChanged={loadCategories}
        onClose={closeImport}
        onImported={imported}
      />
    </main>
  );
}
