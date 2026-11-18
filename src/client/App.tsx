import { useEffect, useState, type FormEvent } from "react";
import { type ImportRow } from "./csv";
import { TransactionsDialog, type Detail } from "./TransactionsDialog";
import { ReviewDialog, UploadDialog, type Category, type ImportResult } from "./ImportDialogs";

type SummaryRow = { category: string; month: string; total_cents: number };

const UNCATEGORIZED = "Uncategorized";
const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

const fmt = (cents: number) => (cents / 100).toFixed(2);

const linkButton: React.CSSProperties = {
  background: "none",
  border: "none",
  padding: 0,
  font: "inherit",
  color: "inherit",
  cursor: "pointer",
  textDecoration: "underline dotted",
};

const th = (align: "left" | "right"): React.CSSProperties => ({
  textAlign: align,
  padding: "6px 10px",
  borderBottom: "1px solid #999",
  whiteSpace: "nowrap",
});
const td = (align: "left" | "right", value?: number): React.CSSProperties => ({
  textAlign: align,
  padding: "4px 10px",
  borderBottom: "1px solid #eee",
  whiteSpace: "nowrap",
  color: value !== undefined && value < 0 ? "#b00020" : undefined,
});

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
  const categoryNames = [...new Set(summary.map((r) => r.category))].sort((a, b) =>
    a === UNCATEGORIZED ? 1 : b === UNCATEGORIZED ? -1 : a.localeCompare(b)
  );
  const cell = new Map(summary.map((r) => [`${r.category}|${r.month}`, r.total_cents]));
  const monthTotal = (m: string) =>
    summary.filter((r) => r.month === m).reduce((sum, r) => sum + r.total_cents, 0);
  const detailTitle = detail
    ? `${detail.category ?? "All categories"} · ${monthLabel(detail.month)}`
    : "";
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
        <button>Add</button>
      </form>
      {notice && <p style={{ background: "#eef7ee", padding: 8 }}>{notice}</p>}
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {summary.length === 0 ? (
        <p>No transactions yet. Import a CSV or add one above.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead>
              <tr>
                <th style={th("left")}>Category</th>
                {months.map((m) => (
                  <th key={m} style={th("right")}>{monthLabel(m)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {categoryNames.map((name) => (
                <tr key={name}>
                  <td style={td("left")}>{name}</td>
                  {months.map((m) => (
                    <td key={m} style={td("right", cell.get(`${name}|${m}`))}>
                      {cell.has(`${name}|${m}`) && (
                        <button
                          style={linkButton}
                          title="Show transactions"
                          onClick={() => setDetail({ category: name, month: m })}
                        >
                          {fmt(cell.get(`${name}|${m}`)!)}
                        </button>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ fontWeight: "bold", borderTop: "2px solid #333" }}>
                <td style={td("left")}>Total</td>
                {months.map((m) => (
                  <td key={m} style={td("right", monthTotal(m))}><button
                      style={linkButton}
                      title="Show all transactions for the month"
                      onClick={() => setDetail({ category: null, month: m })}
                    >
                      {fmt(monthTotal(m))}
                    </button>
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      )}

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
