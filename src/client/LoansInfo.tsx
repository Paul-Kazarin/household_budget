import { useCallback, useEffect, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from "react";
import { cardStyle, panelStyle } from "./cardStyle";
import { SectionTitle, useSection } from "./sections";
import { bpToText, loanTotals, paidOffCents, paidOffPercent, rateToBp, type Loan } from "./loans";
import { toCents } from "./money";
import { fmt } from "./tableStyles";
import { t } from "./i18n";

const th: CSSProperties = { textAlign: "left", padding: "6px 8px", borderBottom: "1px solid var(--line)", whiteSpace: "nowrap", fontSize: 13 };
const td: CSSProperties = { padding: "4px 8px", borderBottom: "1px solid var(--rowline)", verticalAlign: "middle" };
const num: CSSProperties = { textAlign: "right", whiteSpace: "nowrap" };
const pct = (n: number) => `${n.toFixed(2)}%`;
const money = (cents: number) => (
  <span style={{ color: cents < 0 ? "var(--neg)" : undefined }}>{fmt(cents)}</span>
);

type Draft = {
  loan_type: string;
  lender: string;
  description: string;
  rate: string;
  initial: string;
  current: string;
  monthly: string;
  start: string;
  end: string;
};
const EMPTY: Draft = { loan_type: "", lender: "", description: "", rate: "", initial: "", current: "", monthly: "", start: "", end: "" };
const toDraft = (l: Loan): Draft => ({
  loan_type: l.loan_type,
  lender: l.lender,
  description: l.description,
  rate: bpToText(l.interest_rate_bp),
  initial: fmt(l.initial_amount_cents),
  current: fmt(l.current_balance_cents),
  monthly: l.monthly_payment_cents ? fmt(l.monthly_payment_cents) : "",
  start: l.start_date,
  end: l.end_date ?? "",
});

// The request body for a draft, or a message saying what to fix.
const body = (d: Draft): { ok: true; json: Record<string, unknown> } | { ok: false; message: string } => {
  const loan_type = d.loan_type.trim();
  const lender = d.lender.trim();
  const rate = rateToBp(d.rate);
  const initial = toCents(d.initial);
  const current = toCents(d.current);
  const monthly = d.monthly.trim() === "" ? 0 : toCents(d.monthly); // empty means not entered
  if (!loan_type) return { ok: false, message: t("Enter the type of loan.") };
  if (!lender) return { ok: false, message: t("Enter the lender.") };
  if (d.description.trim().length > 500) return { ok: false, message: t("The description is longer than 500 characters.") };
  if (rate === null) return { ok: false, message: t("Enter an interest rate from 0 to 100.") };
  if (initial === null || initial <= 0) return { ok: false, message: t("Enter an initial amount above zero.") };
  if (current === null || current < 0) return { ok: false, message: t("Enter the current balance (zero or more).") };
  if (monthly === null || monthly < 0) return { ok: false, message: t("Enter the monthly payment (zero or more), or leave it empty.") };
  if (!d.start) return { ok: false, message: t("Choose the start date.") };
  if (d.end && d.end < d.start) return { ok: false, message: t("The end date is before the start date.") };
  return {
    ok: true,
    json: {
      loan_type,
      lender,
      description: d.description.trim(),
      interest_rate_bp: rate,
      initial_amount_cents: initial,
      current_balance_cents: current,
      monthly_payment_cents: monthly,
      start_date: d.start,
      end_date: d.end || null,
    },
  };
};
const failure = async (res: Response, fallback: string) => {
  const b = (await res.json().catch(() => null)) as { error?: string } | null;
  return b?.error ? `${b.error}.` : fallback;
};

const field = (d: Draft, set: (d: Draft) => void, key: keyof Draft, label: string, extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {}) => (
  <input
    aria-label={t(label)}
    value={d[key]}
    onChange={(e) => set({ ...d, [key]: e.target.value })}
    {...extra}
    placeholder={extra.placeholder ? t(extra.placeholder) : undefined}
  />
);


/**
 * The Loans Info tab: the entry form is its own section at the top, the table of loans is a section under it. Both open
 * and close. Paid off and the totals are calculated. `version` goes up when the form adds a loan, so the table reloads.
 */
export function LoansInfo() {
  const [version, setVersion] = useState(0);
  return (
    <div style={panelStyle}>
      <AddLoan onAdded={() => setVersion((v) => v + 1)} />
      <Editor version={version} />
      <datalist id="loan-types">
        {["Mortgage", "Auto loan", "Student loan", "Personal loan", "HELOC", "Credit card"].map((ty) => (
          <option key={ty} value={ty} />
        ))}
      </datalist>
    </div>
  );
}
function AddLoan({ onAdded }: { onAdded: () => void }) {
  const { id, open, toggle } = useSection("Add a loan");
  const [error, setError] = useState("");
  const [draftNew, setDraftNew] = useState<Draft>(EMPTY);
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const b = body(draftNew);
    if (!b.ok) return setError(b.message);
    const res = await fetch("/api/loans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b.json),
    });
    if (!res.ok) return setError(await failure(res, "Could not add the loan."));
    setError("");
    setDraftNew(EMPTY);
    onAdded();
  };
  return (
    <section aria-label={t("Add a loan")} style={cardStyle}>
      <SectionTitle id={id} open={open} onToggle={toggle} style={{ marginTop: 0 }}>{t("Add a loan")}</SectionTitle>
      {open && (
        <>
          {error && <p style={{ color: "var(--err)", margin: "0 0 8px" }}>{error}</p>}
      <form onSubmit={add} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {field(draftNew, setDraftNew, "loan_type", "New loan type", { placeholder: "Type of loan", maxLength: 100, list: "loan-types", style: { width: 120 } })}
        {field(draftNew, setDraftNew, "lender", "New loan lender", { placeholder: "Lender", maxLength: 200, style: { width: 130 } })}
        {field(draftNew, setDraftNew, "description", "New loan description", { placeholder: "Description (optional)", maxLength: 500, style: { width: 170 } })}
        {field(draftNew, setDraftNew, "rate", "New loan interest rate", { type: "number", step: "0.01", min: 0, max: 100, placeholder: "Rate, %", style: { width: 80 } })}
        {field(draftNew, setDraftNew, "initial", "New loan initial amount", { type: "number", step: "0.01", min: 0.01, placeholder: "Initial amount", style: { width: 120 } })}
        {field(draftNew, setDraftNew, "current", "New loan current balance", { type: "number", step: "0.01", min: 0, placeholder: "Current balance", style: { width: 120 } })}
        {field(draftNew, setDraftNew, "monthly", "New loan monthly payment", { type: "number", step: "0.01", min: 0, placeholder: "Monthly payment", style: { width: 130 } })}
        <label>
          {t("Start")} {field(draftNew, setDraftNew, "start", "New loan start date", { type: "date" })}
        </label>
        <label>
          {t("End")} {field(draftNew, setDraftNew, "end", "New loan end date", { type: "date", min: draftNew.start || undefined })}
        </label>
        <button>{t("Add")}</button>
      </form>
        </>
      )}
    </section>
  );
}
function Editor({ version }: { version: number }) {
  const { id: sectionId, open: sectionOpen, toggle: toggleSection } = useSection("Loans info");
  const [loans, setLoans] = useState<Loan[] | null>(null);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);

  const load = useCallback(async () => {
    const res = await fetch("/api/loans");
    if (!res.ok) return setError(t("Failed to load the loans."));
    setLoans(await res.json());
  }, []);
  useEffect(() => {
    load();
  }, [load, version]);

  const startEdit = (l: Loan) => {
    setEditingId(l.id);
    setDraft(toDraft(l));
    setError("");
  };
  const cancelEdit = () => {
    setEditingId(null);
    setError("");
  };
  const saveEdit = async () => {
    if (editingId === null) return;
    const b = body(draft);
    if (!b.ok) return setError(b.message);
    const res = await fetch(`/api/loans/${editingId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(b.json),
    });
    if (!res.ok) return setError(await failure(res, "Could not save the loan."));
    setError("");
    setEditingId(null);
    await load();
  };
  const remove = async (l: Loan) => {
    if (!window.confirm(t("Delete the {type} from {lender}?", { type: l.loan_type, lender: l.lender }))) return;
    const res = await fetch(`/api/loans/${l.id}`, { method: "DELETE" });
    if (!res.ok) return setError(await failure(res, "Could not delete the loan."));
    setError("");
    if (editingId === l.id) setEditingId(null);
    await load();
  };
  // Enter saves and Escape cancels the edit. Escape is kept from closing the whole dialog.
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

  const totals = loans ? loanTotals(loans) : null;
  return (
    <section aria-label={t("Loans info")} style={cardStyle}>
      <SectionTitle id={sectionId} open={sectionOpen} onToggle={toggleSection} style={{ marginTop: 0 }}>{t("Loans info")}</SectionTitle>
      {sectionOpen && (
        <>
      {error && <p style={{ color: "var(--err)", margin: "0 0 8px" }}>{error}</p>}
      {loans === null ? (
        <p>{t("Loading…")}</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead>
              <tr style={{ position: "sticky", top: 0, background: "var(--card)" }}>
                <th style={th}>{t("Type of loan")}</th>
                <th style={th}>{t("Lender")}</th>
                <th style={th}>{t("Description")}</th>
                <th style={{ ...th, ...num }}>{t("Interest rate")}</th>
                <th style={{ ...th, ...num }}>{t("Initial amount")}</th>
                <th style={{ ...th, ...num }}>{t("Current balance")}</th>
                <th style={{ ...th, ...num }}>{t("Monthly payment")}</th>
                <th style={{ ...th, ...num }}>{t("Paid off, $")}</th>
                <th style={{ ...th, ...num }}>{t("Paid off, %")}</th>
                <th style={th}>{t("Start date")}</th>
                <th style={th}>{t("End date")}</th>
                <th style={th} />
              </tr>
            </thead>
            <tbody>
              {loans.length === 0 && (
                <tr>
                  <td style={td} colSpan={12}>{t("No loans yet. Add one below.")}</td>
                </tr>
              )}
              {loans.map((l) =>
                editingId === l.id ? (
                  <tr key={l.id} style={{ background: "var(--edit)" }} onKeyDown={onEditKeyDown}>
                    <td style={td}>{field(draft, setDraft, "loan_type", "Type of loan", { maxLength: 100, style: { width: 110 }, autoFocus: true, list: "loan-types" })}</td>
                    <td style={td}>{field(draft, setDraft, "lender", "Lender", { maxLength: 200, style: { width: 120 } })}</td>
                    <td style={td}>{field(draft, setDraft, "description", "Description", { maxLength: 500, style: { width: 150 } })}</td>
                    <td style={{ ...td, ...num }}>{field(draft, setDraft, "rate", "Interest rate, %", { type: "number", step: "0.01", min: 0, max: 100, style: { width: 70, textAlign: "right" } })}</td>
                    <td style={{ ...td, ...num }}>{field(draft, setDraft, "initial", "Initial amount", { type: "number", step: "0.01", min: 0.01, style: { width: 110, textAlign: "right" } })}</td>
                    <td style={{ ...td, ...num }}>{field(draft, setDraft, "current", "Current balance", { type: "number", step: "0.01", min: 0, style: { width: 110, textAlign: "right" } })}</td>
                    <td style={{ ...td, ...num }}>{field(draft, setDraft, "monthly", "Monthly payment", { type: "number", step: "0.01", min: 0, style: { width: 90, textAlign: "right" } })}</td>
                    <td style={{ ...td, ...num, color: "var(--faint)" }} colSpan={2}>{t("calculated")}</td>
                    <td style={td}>{field(draft, setDraft, "start", "Start date", { type: "date" })}</td>
                    <td style={td}>{field(draft, setDraft, "end", "End date", { type: "date", min: draft.start || undefined })}</td>
                    <td style={{ ...td, whiteSpace: "nowrap", position: "sticky", right: 0, background: "var(--edit)", boxShadow: "-8px 0 8px -8px rgba(0,0,0,0.35)" }}>
                      <button onClick={saveEdit}>{t("Save")}</button> <button onClick={cancelEdit}>{t("Cancel")}</button>
                    </td>
                  </tr>
                ) : (
                  <tr
                    key={l.id}
                    title={editingId === null ? t("Click to edit") : undefined}
                    tabIndex={0}
                    style={{ cursor: editingId === null ? "pointer" : "default" }}
                    onClick={() => {
                      if (editingId === null) startEdit(l);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && e.target === e.currentTarget && editingId === null) startEdit(l);
                    }}
                  >
                    <td style={td}>{l.loan_type}</td>
                    <td style={td}>{l.lender}</td>
                    <td style={{ ...td, maxWidth: 220, overflowWrap: "anywhere" }}>{l.description}</td>
                    <td style={{ ...td, ...num }}>{pct(l.interest_rate_bp / 100)}</td>
                    <td style={{ ...td, ...num }}>{fmt(l.initial_amount_cents)}</td>
                    <td style={{ ...td, ...num }}>{fmt(l.current_balance_cents)}</td>
                    <td style={{ ...td, ...num }}>{l.monthly_payment_cents ? fmt(l.monthly_payment_cents) : ""}</td>
                    <td style={{ ...td, ...num }}>{money(paidOffCents(l))}</td>
                    <td style={{ ...td, ...num }}>{pct(paidOffPercent(l))}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{l.start_date}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{l.end_date ?? ""}</td>
                    <td style={{ ...td, textAlign: "right" }}>
                      <button
                        aria-label={t("Delete {name}", { name: `${l.loan_type} ${l.lender}` })}
                        onClick={(e) => {
                          e.stopPropagation();
                          remove(l);
                        }}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                )
              )}
            </tbody>
            {loans.length > 0 && totals && (
              <tfoot>
                <tr style={{ fontWeight: "bold" }}>
                  <td style={{ ...td, borderTop: "2px solid var(--text2)" }} colSpan={3}>{t("Total")}</td>
                  <td
                    style={{ ...td, ...num, borderTop: "2px solid var(--text2)" }}
                    title={t("Average interest rate, weighted by what is still owed on each loan")}
                  >
                    {totals.weighted_rate_bp === null ? "" : pct(totals.weighted_rate_bp / 100)}
                  </td>
                  <td style={{ ...td, ...num, borderTop: "2px solid var(--text2)" }}>{fmt(totals.initial_amount_cents)}</td>
                  <td style={{ ...td, ...num, borderTop: "2px solid var(--text2)" }}>{fmt(totals.current_balance_cents)}</td>
                  <td style={{ ...td, ...num, borderTop: "2px solid var(--text2)" }} title={t("Everything paid on the loans each month")}>
                    {fmt(totals.monthly_payment_cents)}
                  </td>
                  <td style={{ ...td, ...num, borderTop: "2px solid var(--text2)" }}>{money(totals.paid_off_cents)}</td>
                  <td style={{ ...td, ...num, borderTop: "2px solid var(--text2)" }} title={t("Of the combined initial amount")}>
                    {pct(totals.paid_off_percent)}
                  </td>
                  <td style={{ ...td, borderTop: "2px solid var(--text2)" }} colSpan={3} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      <p style={{ fontSize: 13, color: "var(--muted)", margin: "10px 0 0" }}>
        {t("Paid off is the initial amount minus the current balance, and as a percentage of the initial amount. The Total row adds the amounts up, its percentage is of the combined initial amount, and its interest rate is the average weighted by what is still owed. Click a loan to edit it (Enter saves, Esc cancels). The monthly payment, the description and the end date are optional.")}
      </p>
        </>
      )}
    </section>
  );
}
