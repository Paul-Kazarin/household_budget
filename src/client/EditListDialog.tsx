import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { Dialog } from "./Dialog";
import { SubcategoriesDialog } from "./SubcategoriesDialog";
import { AccountTypesDialog, type AccountType } from "./AccountTypesDialog";
import { CategoryFlowDialog, type FlowTarget } from "./CategoryFlowDialog";
import { fmt } from "./tableStyles";


type Row = {
  id: number;
  name: string;
  uses: number;
  subcategories?: number;
  initial_balance_cents?: number;
  type_id?: number | null;
  type?: string | null;
  statement_day?: number | null;
};

// "12.50" -> 1250. Blank counts as 0. Null when it is not a usable number.
function toCents(text: string): number | null {
  if (text.trim() === "") return 0;
  const n = Number(text);
  if (!Number.isFinite(n) || Math.abs(n) > 1e9) return null;
  return Math.round(n * 100);
}

// "15" -> 15, "" -> null (not set). `undefined` when it is not a whole number from 1 to 31.
function toStatementDay(text: string): number | null | undefined {
  if (text.trim() === "") return null;
  const n = Number(text);
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : undefined;
}
const STATEMENT_LABEL = "Statement's Day of Month";
/** What differs between the lists this dialog can edit (categories, bank accounts). */
export type ListConfig = {
  title: string;
  endpoint: string; // e.g. "/api/categories"
  singular: string; // e.g. "category"
  hint: string;
  /** Delete is blocked while something uses the row (accounts), instead of just warned about (categories). */
  blockDeleteWhenUsed: boolean;
  /** Shows and edits an "Initial balance" for each row (bank accounts). */
  balanceField: boolean;
  /** Shows and edits the "Statement's Day of Month" of each row (bank accounts). */
  statementField?: boolean;
  /** Shows and edits the "Type" of each row (bank accounts), chosen from the user's own account types. */
  typeField: boolean;
  /** Clicking a row opens its subcategories (categories); renaming then has its own button. */
  subcategories?: boolean;
  deleteWarning: (r: { name: string; uses: number; subcategories?: number }) => string;
};

export const CATEGORIES: ListConfig = {
  title: "Categories",
  endpoint: "/api/categories",
  singular: "category",
  hint: "Click a category to add, rename or delete its subcategories. Use Rename to rename the category (Enter saves, Esc cancels). Deleting a category keeps its items and makes them Uncategorized.",
  blockDeleteWhenUsed: false,
  balanceField: false,
  typeField: false,
  subcategories: true,
  deleteWarning: (r) =>
    (r.uses > 0
      ? `${r.uses} transaction, payment or income item(s) use it and will become Uncategorized.`
      : "Nothing uses it.") + (r.subcategories ? ` Its ${r.subcategories} subcategory(ies) will be deleted.` : ""),
};

export const BANK_ACCOUNTS: ListConfig = {
  title: "Bank accounts",
  endpoint: "/api/accounts",
  singular: "bank account",
  hint: "Click an account to change its name, type, initial balance or statement day. Enter saves, Esc cancels. An account that transactions, monthly payments or income use cannot be deleted. Use Account types to add, rename or delete the types.",
  blockDeleteWhenUsed: true,
  balanceField: true,
  typeField: true,
  statementField: true,
  deleteWarning: () => "",
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function EditListDialog({
  open,
  config,
  onClose,
  onChanged,
}: {
  open: boolean;
  config: ListConfig;
  onClose: () => void;
  /** Called after any add, rename or delete so the page can reload what shows these names. */
  onChanged: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={config.title} width={config.balanceField ? 980 : 560}>
      <ListEditor config={config} onClose={onClose} onChanged={onChanged} />
    </Dialog>
  );
}

// Rendered only while the dialog is open, so its state resets each time.
function ListEditor({
  config,
  onClose,
  onChanged,
}: {
  config: ListConfig;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { endpoint, singular } = config;
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("");
  const [newBalance, setNewBalance] = useState("");
  const [newStatement, setNewStatement] = useState("");
  const [draftStatement, setDraftStatement] = useState("");
  const [types, setTypes] = useState<AccountType[]>([]);
  const [newType, setNewType] = useState<number | null>(null);
  const [draftType, setDraftType] = useState<number | null>(null);
  const [typesOpen, setTypesOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [draftBalance, setDraftBalance] = useState("");
  const [subOf, setSubOf] = useState<Row | null>(null);
  const [detailsOf, setDetailsOf] = useState<FlowTarget | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(endpoint);
    if (!res.ok) return setError(`Failed to load the ${singular} list.`);
    setRows(await res.json());
  }, [endpoint, singular]);

  useEffect(() => {
    load();
  }, [load]);
  // The account types to choose from (bank accounts). The new-account type defaults to Debit, else the first one.
  const loadTypes = useCallback(async () => {
    if (!config.typeField) return;
    const res = await fetch("/api/account-types");
    if (!res.ok) return;
    const list: AccountType[] = await res.json();
    setTypes(list);
    setNewType((cur) =>
      cur !== null && list.some((t) => t.id === cur)
        ? cur
        : (list.find((t) => t.name.toLowerCase() === "debit") ?? list[0])?.id ?? null
    );
  }, [config.typeField]);
  useEffect(() => {
    loadTypes();
  }, [loadTypes]);

  const failure = async (res: Response, fallback: string) => {
    if (res.status === 409) return `That ${singular} already exists.`;
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return body?.error ? `${body.error}.` : fallback;
  };

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return setError(`Enter a ${singular} name.`);
    const balance = config.balanceField ? toCents(newBalance) : 0;
    if (balance === null) return setError("Enter a valid initial balance.");
    const statement = config.statementField ? toStatementDay(newStatement) : null;
    if (statement === undefined) return setError(`${STATEMENT_LABEL} must be a whole number from 1 to 31, or empty.`);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        config.balanceField
          ? {
              name,
              initial_balance_cents: balance,
              ...(config.typeField && newType !== null ? { type_id: newType } : {}),
              ...(statement !== null ? { statement_day: statement } : {}),
            }
          : { name }
      ),
    });
    if (!res.ok) return setError(await failure(res, `Could not add the ${singular}.`));
    setError("");
    setNewName("");
    setNewBalance("");
    setNewStatement("");
    await load();
    onChanged();
  };

  const startEdit = (r: Row) => {
    setEditingId(r.id);
    setDraft(r.name);
    setDraftBalance(fmt(r.initial_balance_cents ?? 0));
    setDraftType(r.type_id ?? null);
    setDraftStatement(r.statement_day == null ? "" : String(r.statement_day));
    setError("");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft("");
  };

  const saveEdit = async () => {
    const row = rows?.find((r) => r.id === editingId);
    if (!row) return;
    const name = draft.trim();
    if (!name) return setError(`Enter a ${singular} name.`);
    // Send only what changed.
    const changes: { name?: string; initial_balance_cents?: number; type_id?: number | null; statement_day?: number | null } = {};
    if (name !== row.name) changes.name = name;
    if (config.balanceField) {
      const balance = toCents(draftBalance);
      if (balance === null) return setError("Enter a valid initial balance.");
      if (balance !== (row.initial_balance_cents ?? 0)) changes.initial_balance_cents = balance;
    }
    if (config.typeField && draftType !== (row.type_id ?? null)) changes.type_id = draftType;
    if (config.statementField) {
      const statement = toStatementDay(draftStatement);
      if (statement === undefined) return setError(`${STATEMENT_LABEL} must be a whole number from 1 to 31, or empty.`);
      if (statement !== (row.statement_day ?? null)) changes.statement_day = statement;
    }
    if (Object.keys(changes).length === 0) return cancelEdit();
    const res = await fetch(`${endpoint}/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    if (!res.ok) return setError(await failure(res, `Could not rename the ${singular}.`));
    setError("");
    cancelEdit();
    await load();
    onChanged();
  };

  // Enter saves and Escape cancels the edit. Escape is kept from closing the whole dialog.
  const onEditKeyDown = (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cancelEdit();
      setError("");
    } else if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
      e.preventDefault();
      saveEdit();
    }
  };

  const remove = async (r: Row) => {
    if (config.blockDeleteWhenUsed && r.uses > 0) return;
    const warning = config.deleteWarning(r);
    if (!window.confirm(`Delete the ${singular} "${r.name}"?${warning ? ` ${warning}` : ""}`)) return;
    const res = await fetch(`${endpoint}/${r.id}`, { method: "DELETE" });
    if (!res.ok) return setError(await failure(res, `Could not delete the ${singular}.`));
    setError("");
    if (editingId === r.id) cancelEdit();
    await load();
    onChanged();
  };

  return (
    <>
      <form onSubmit={add} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <input
          aria-label={`New ${singular} name`}
          placeholder={`New ${singular}`}
          value={newName}
          maxLength={100}
          onChange={(e) => setNewName(e.target.value)}
          style={{ flex: 1 }}
        />
        {config.typeField && (
          <select
            aria-label="Account type"
            value={newType ?? ""}
            disabled={types.length === 0}
            onChange={(e) => setNewType(e.target.value ? Number(e.target.value) : null)}
          >
            {types.length === 0 && <option value="">No types yet</option>}
            {types.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        )}
        {config.balanceField && (
          <input
            aria-label="Initial balance"
            placeholder="Initial balance"
            type="number"
            step="0.01"
            value={newBalance}
            onChange={(e) => setNewBalance(e.target.value)}
            style={{ width: 130 }}
          />
        )}
        {config.statementField && (
          <input
            aria-label={STATEMENT_LABEL}
            placeholder={STATEMENT_LABEL}
            type="number"
            min={1}
            max={31}
            step={1}
            value={newStatement}
            onChange={(e) => setNewStatement(e.target.value)}
            style={{ width: 175 }}
          />
        )}
        <button>Add</button>
      </form>
      {error && <p style={{ color: "var(--err)", margin: "0 0 8px" }}>{error}</p>}
      {rows === null ? (
        <p>Loading…</p>
      ) : rows.length === 0 ? (
        <p>No {singular}s yet.</p>
      ) : (
        <div style={{ maxHeight: "50vh", overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", position: "sticky", top: 0, background: "var(--card)" }}>
                <th>Name</th>
                {config.typeField && <th>Type</th>}
                {config.balanceField && <th style={{ textAlign: "right" }}>Initial balance</th>}
                {config.statementField && <th style={{ textAlign: "right" }}>{STATEMENT_LABEL}</th>}
                {config.subcategories && <th style={{ textAlign: "right" }}>Subcategories</th>}
                <th style={{ textAlign: "right" }}>Used by</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) =>
                editingId === r.id ? (
                  <tr key={r.id} style={{ background: "var(--edit)" }} onKeyDown={onEditKeyDown}>
                    <td>
                      <input
                        aria-label={`${capitalize(singular)} name`}
                        autoFocus
                        value={draft}
                        maxLength={100}
                        style={{ width: "100%", boxSizing: "border-box" }}
                        onChange={(e) => setDraft(e.target.value)}
                      />
                    </td>
                    {config.typeField && (
                      <td>
                        <select
                          aria-label="Account type"
                          value={draftType ?? ""}
                          onChange={(e) => setDraftType(e.target.value ? Number(e.target.value) : null)}
                        >
                          {draftType === null && <option value="">No type</option>}
                          {types.map((t) => (
                            <option key={t.id} value={t.id}>{t.name}</option>
                          ))}
                        </select>
                      </td>
                    )}
                    {config.balanceField && (
                      <td style={{ textAlign: "right" }}>
                        <input
                          aria-label="Initial balance"
                          type="number"
                          step="0.01"
                          value={draftBalance}
                          style={{ width: 110, textAlign: "right" }}
                          onChange={(e) => setDraftBalance(e.target.value)}
                        />
                      </td>
                    )}
                    {config.statementField && (
                      <td style={{ textAlign: "right" }}>
                        <input
                          aria-label={STATEMENT_LABEL}
                          type="number"
                          min={1}
                          max={31}
                          step={1}
                          value={draftStatement}
                          style={{ width: 70, textAlign: "right" }}
                          onChange={(e) => setDraftStatement(e.target.value)}
                        />
                      </td>
                    )}
                    {config.subcategories && <td style={{ textAlign: "right" }}>{r.subcategories ?? 0}</td>}
                    <td style={{ textAlign: "right" }}>{r.uses}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap", position: "sticky", right: 0, background: "var(--edit)", boxShadow: "-8px 0 8px -8px rgba(0,0,0,0.35)" }}>
                      <button onClick={saveEdit}>Save</button> <button onClick={cancelEdit}>Cancel</button>
                    </td>
                  </tr>
                ) : (
                  <tr
                    key={r.id}
                    title={editingId === null ? (config.subcategories ? "Click to edit its subcategories" : "Click to rename") : undefined}
                    tabIndex={0}
                    style={{ cursor: editingId === null ? "pointer" : "default" }}
                    onClick={() => {
                      if (editingId !== null) return;
                      if (config.subcategories) setSubOf(r);
                      else startEdit(r);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && e.target === e.currentTarget && editingId === null) {
                        if (config.subcategories) setSubOf(r);
                        else startEdit(r);
                      }
                    }}
                  >
                    <td style={{ padding: "4px 0" }}>{r.name}</td>
                    {config.typeField && (
                      <td>{r.type ?? ""}</td>
                    )}
                    {config.balanceField && (
                      <td style={{ textAlign: "right", color: (r.initial_balance_cents ?? 0) < 0 ? "var(--neg)" : undefined }}>
                        {fmt(r.initial_balance_cents ?? 0)}
                      </td>
                    )}
                    {config.statementField && <td style={{ textAlign: "right" }}>{r.statement_day ?? ""}</td>}
                    {config.subcategories && <td style={{ textAlign: "right", color: "var(--muted)" }}>{r.subcategories ?? 0}</td>}
                    <td style={{ textAlign: "right", color: "var(--muted)" }}>{r.uses}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {config.subcategories && (
                        <>
                          <button
                            aria-label={`Details ${r.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setDetailsOf({ categoryId: r.id, categoryName: r.name });
                            }}
                          >
                            Details
                          </button>{" "}
                          <button
                            aria-label={`Rename ${r.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              startEdit(r);
                            }}
                          >
                            Rename
                          </button>{" "}
                        </>
                      )}
                      <button
                        aria-label={`Delete ${r.name}`}
                        disabled={config.blockDeleteWhenUsed && r.uses > 0}
                        title={
                          config.blockDeleteWhenUsed && r.uses > 0
                            ? `In use by ${r.uses} item(s), so it cannot be deleted`
                            : undefined
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          remove(r);
                        }}
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      )}
      <p style={{ fontSize: 13, color: "var(--muted)", margin: "10px 0 0" }}>{config.hint}</p>
      <div style={{ display: "flex", justifyContent: config.typeField ? "space-between" : "flex-end", marginTop: 12 }}>
        {config.typeField && <button onClick={() => setTypesOpen(true)}>Account types</button>}
        <button onClick={onClose}>Close</button>
      </div>
      {config.typeField && (
        <AccountTypesDialog
          open={typesOpen}
          onClose={() => setTypesOpen(false)}
          onChanged={() => {
            loadTypes();
            load();
            onChanged();
          }}
        />
      )}
      {config.subcategories && <CategoryFlowDialog target={detailsOf} onClose={() => setDetailsOf(null)} />}
      {config.subcategories && (
        <SubcategoriesDialog
          category={subOf}
          onClose={() => setSubOf(null)}
          onChanged={() => {
            load();
            onChanged();
          }}
        />
      )}
    </>
  );
}
