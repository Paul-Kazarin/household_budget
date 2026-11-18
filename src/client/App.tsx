import { useEffect, useState, type FormEvent } from "react";
import { type ImportRow } from "./csv";
import { TransactionsDialog, type Detail, type Kind } from "./TransactionsDialog";
import { SummaryTable, monthLabel, type SummaryRow } from "./SummaryTable";
import { ReviewDialog, UploadDialog, type Category, type ImportResult } from "./ImportDialogs";

const fmt = (cents: number) => (cents / 100).toFixed(2);

export function App() {
  const [summary, setSummary] = useState<SummaryRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [stage, setStage] = useState<"closed" | "upload" | "review">("closed");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [detail, setDetail] = useState<Detail | null>(null);

  const load = async () => {
    const res = await fetch("/api/summary");
    if (!res.ok) return setError("Failed to load summary");
    setSummary(await res.json());
  };

  const loadCategories = async () => {
    const res = await fetch("/api/categories");
    if (res.ok) setCategories(await res.json());
  };

  useEffect(() => {
    load();
    loadCategories();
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
        category_id: f.get("category_id") ? Number(f.get("category_id")) : null,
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
  const balance = summary.reduce((sum, r) => sum + r.total_cents, 0);

  return (
    <main style={{ maxWidth: 1100, margin: "2rem auto", fontFamily: "sans-serif" }}>
      <h1>Personal Budget</h1>
      <p>Balance: <strong>{fmt(balance)}</strong></p>
      <div style={{ marginBottom: 16 }}>
        <button onClick={() => setStage("upload")}>Import transactions</button>
      </div>
      <form onSubmit={add} style={{ display: "flex", gap: 8, marginBottom: 16 }}>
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

      <TransactionsDialog
        detail={detail}
        title={detailTitle}
        onClose={() => setDetail(null)}
        onChanged={load}
      />
      <UploadDialog
        open={stage === "upload"}
        onClose={closeImport}
        onParsed={(r) => {
          setRows(r);
          setStage("review");
        }}
      />
      <ReviewDialog
        open={stage === "review"}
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
