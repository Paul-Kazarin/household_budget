import { useState, type FormEvent } from "react";
import { SubcategorySelect, type Subcategory } from "./SubcategorySelect";
import { Dialog } from "./Dialog";
import { AccountSelect, type Account } from "./AccountSelect";
import { parseBankCsv, type ImportRow } from "./csv";
import { t } from "./i18n";

export type Category = { id: number; name: string };
export type ImportResult = {
  imported: number;
  skipped_duplicates: number;
  suspicious: number;
  email_sent: boolean;
  email_note: string | null;
};

const MAX_FILE_BYTES = 1_000_000;
const fmt = (cents: number) => (cents / 100).toFixed(2);
// Groups payees ignoring store/reference numbers: tokens with "#", or an optional
// letter followed by digits (e.g. "#03332", "F8209", "025389", "CONF#z12jv0cbj").
const payeeKey = (description: string) => {
  const tokens = description.trim().toUpperCase().split(/\s+/);
  const kept = tokens.filter((t) => !t.includes("#") && !/^[A-Z]?\d+$/.test(t));
  return (kept.length ? kept : tokens).join(" ");
};

const MAX_ROWS = 500;

export function UploadDialog({
  open,
  accounts,
  onAccountsChanged,
  onClose,
  onParsed,
}: {
  open: boolean;
  accounts: Account[];
  onAccountsChanged: () => Promise<void> | void;
  onClose: () => void;
  onParsed: (rows: ImportRow[], warnings: string[]) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={t("Import transactions")} width={620}>
      <UploadForm
        accounts={accounts}
        onAccountsChanged={onAccountsChanged}
        onClose={onClose}
        onParsed={onParsed}
      />
    </Dialog>
  );
}

// Rendered only while the dialog is open, so its state resets each time.
function UploadForm({
  accounts,
  onAccountsChanged,
  onClose,
  onParsed,
}: {
  accounts: Account[];
  onAccountsChanged: () => Promise<void> | void;
  onClose: () => void;
  onParsed: (rows: ImportRow[], warnings: string[]) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [accountIds, setAccountIds] = useState<(number | null)[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const setAccountFor = (index: number, id: number | null) =>
    setAccountIds((prev) => prev.map((v, i) => (i === index ? id : v)));

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (files.length === 0) return setProblems(["Choose at least one CSV file."]);

    const found: string[] = [];
    files.forEach((f, i) => {
      if (accountIds[i] == null) found.push(`${f.name}: ${t("choose a bank account.")}`);
      if (f.size === 0) found.push(`${f.name}: ${t("the file is empty.")}`);
      if (f.size > MAX_FILE_BYTES) found.push(`${f.name}: ${t("file is too large (limit 1 MB).")}`);
    });
    if (found.length) return setProblems(found);

    setBusy(true);
    try {
      const all: ImportRow[] = [];
      const warnings: string[] = [];
      for (const [i, file] of files.entries()) {
        const account = accounts.find((a) => a.id === accountIds[i])!;
        const { rows, errors } = await parseBankCsv(await file.text());
        if (rows.length === 0) {
          found.push(...(errors.length ? errors : [t("No transactions found.")]).map((m) => `${file.name}: ${m}`));
          continue;
        }
        warnings.push(...errors.map((m) => `${file.name}: ${m}`));
        for (const r of rows) {
          all.push({ ...r, key: all.length, account_id: account.id, account_name: account.name });
        }
      }
      if (found.length) return setProblems(found);
      if (all.length > MAX_ROWS) {
        return setProblems([t("{n} transactions in total. Import at most {max} at a time.", { n: all.length, max: MAX_ROWS })]);
      }
      setProblems([]);
      onParsed(all, warnings);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <p>
        {t("Choose one or more bank CSV files and set the bank account for each. Supported columns: Posted Date, Payee or Description, and either Amount or Debit and Credit. Transactions you have already imported are skipped.")}
      </p>
      <input
        type="file"
        accept=".csv,text/csv"
        multiple
        required
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          setFiles(picked);
          setAccountIds(picked.map(() => null));
          setProblems([]);
        }}
      />
      {files.length > 0 && (
        <table style={{ marginTop: 12, borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th>{t("File")}</th>
              <th>{t("Bank account")}</th>
            </tr>
          </thead>
          <tbody>
            {files.map((f, i) => (
              <tr key={`${f.name}-${i}`}>
                <td style={{ paddingRight: 12 }}>{f.name}</td>
                <td>
                  <AccountSelect
                    accounts={accounts}
                    value={accountIds[i] ?? null}
                    onChange={(id) => setAccountFor(i, id)}
                    onCreated={onAccountsChanged}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {problems.length > 0 && (
        <ul style={{ color: "var(--err)", maxHeight: 120, overflow: "auto" }}>
          {problems.slice(0, 10).map((p) => (
            <li key={p}>{p}</li>
          ))}
          {problems.length > 10 && <li>{t("…and {n} more", { n: problems.length - 10 })}</li>}
        </ul>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
        <button type="button" onClick={onClose}>{t("Cancel")}</button>
        <button type="submit" disabled={busy}>{busy ? t("Reading…") : t("Upload")}</button>
      </div>
    </form>
  );
}

export function ReviewDialog({
  open,
  warnings,
  rows,
  categories,
  subcategories,
  onChange,
  onCategoriesChanged,
  onClose,
  onImported,
}: {
  subcategories: Subcategory[];
  open: boolean;
  warnings: string[];
  rows: ImportRow[];
  categories: Category[];
  onChange: (rows: ImportRow[]) => void;
  onCategoriesChanged: () => void;
  onClose: () => void;
  onImported: (result: ImportResult) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [applyToSamePayee, setApplyToSamePayee] = useState(true);

  const update = (key: number, patch: Partial<ImportRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const setCategory = (row: ImportRow, category_id: number | null) => {
    const key = payeeKey(row.description);
    onChange(
      rows.map((r) =>
        r.key === row.key || (applyToSamePayee && payeeKey(r.description) === key)
          ? { ...r, category_id, subcategory_id: null }
          : r
      )
    );
  };

  const setSubcategory = (row: ImportRow, subcategory_id: number | null) => {
    const key = payeeKey(row.description);
    onChange(
      rows.map((r) =>
        r.key === row.key || (applyToSamePayee && payeeKey(r.description) === key && r.category_id === row.category_id)
          ? { ...r, subcategory_id }
          : r
      )
    );
  };
  const addCategory = async () => {
    const name = newCategory.trim();
    if (!name) return;
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (res.status === 409) return setError(t("That category already exists."));
    if (!res.ok) return setError(t("Could not add category."));
    setError("");
    setNewCategory("");
    onCategoriesChanged();
  };

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/transactions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactions: rows.map((r) => ({
            date: r.date,
            amount_cents: r.amount_cents,
            description: r.description,
            reference: r.reference,
            category_id: r.category_id,
            subcategory_id: r.subcategory_id ?? null,
            suspicious: r.suspicious,
            account_id: r.account_id,
          })),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        return setError(t(body?.error ?? "Import failed."));
      }
      onImported(await res.json());
    } catch {
      setError(t("Import failed. Check your connection and try again."));
    } finally {
      setBusy(false);
    }
  };

  const flagged = rows.filter((r) => r.suspicious).length;

  return (
    <Dialog open={open} onClose={onClose} title={t("Review {n} transactions", { n: rows.length })} width={900}>
      {warnings.length > 0 && (
        <details style={{ marginBottom: 8, color: "var(--warn)" }}>
          <summary>{t("{n} rows could not be read and were left out", { n: warnings.length })}</summary>
          <ul style={{ maxHeight: 100, overflow: "auto" }}>
            {warnings.slice(0, 20).map((w) => (
              <li key={w}>{w}</li>
            ))}
            {warnings.length > 20 && <li>{t("…and {n} more", { n: warnings.length - 20 })}</li>}
          </ul>
        </details>
      )}
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <input
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          placeholder={t("New category")}
          maxLength={100}
        />
        <button type="button" onClick={addCategory}>{t("Add category")}</button>
      </div>
      <label style={{ display: "block", marginBottom: 8 }}>
        <input
          type="checkbox"
          checked={applyToSamePayee}
          onChange={(e) => setApplyToSamePayee(e.target.checked)}
        />{" "}
        {t("Apply a category or subcategory to all rows with the same payee")}
      </label>
      <div style={{ maxHeight: "55vh", overflow: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ textAlign: "left", position: "sticky", top: 0, background: "var(--card)" }}>
              <th>{t("Date")}</th>
              <th>{t("Payee")}</th>
              <th>{t("Bank account")}</th>
              <th style={{ textAlign: "right" }}>{t("Amount")}</th>
              <th>{t("Category")}</th>
              <th>{t("Subcategory")}</th>
              <th>{t("Suspicious")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} style={{ background: r.suspicious ? "var(--suspect)" : undefined }}>
                <td>{r.date}</td>
                <td>{r.description}</td>
                <td>{r.account_name}</td>
                <td style={{ textAlign: "right" }}>{fmt(r.amount_cents)}</td>
                <td>
                  <select
                    value={r.category_id ?? ""}
                    style={r.category_id == null ? { background: "var(--uncat)" } : undefined}
                    onChange={(e) => setCategory(r, e.target.value ? Number(e.target.value) : null)}
                  >
                    <option value="">{t("Uncategorized")}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <SubcategorySelect
                    subcategories={subcategories}
                    categoryId={r.category_id}
                    value={r.subcategory_id ?? null}
                    onChange={(id) => setSubcategory(r, id)}
                  />
                </td>
                <td style={{ textAlign: "center" }}>
                  <input
                    type="checkbox"
                    checked={r.suspicious}
                    aria-label={t("Suspicious: {d}", { d: r.description })}
                    onChange={(e) => update(r.key, { suspicious: e.target.checked })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && <p style={{ color: "var(--err)" }}>{error}</p>}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16 }}>
        <span>{flagged > 0 ? t("{n} flagged: will be emailed for investigation", { n: flagged }) : t("None flagged")}</span>
        <span style={{ display: "flex", gap: 8 }}>
          <button type="button" onClick={onClose} disabled={busy}>{t("Cancel")}</button>
          <button type="button" onClick={submit} disabled={busy}>
            {busy ? t("Saving…") : t("Import {n} transactions", { n: rows.length })}
          </button>
        </span>
      </div>
    </Dialog>
  );
}
