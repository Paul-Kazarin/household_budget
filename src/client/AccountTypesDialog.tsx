import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { Dialog } from "./Dialog";

export type AccountType = { id: number; name: string; uses: number };

/** Add, rename and delete account types (the choices for the Type of a bank account). */
export function AccountTypesDialog({
  open,
  onClose,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  /** Called after any add, rename or delete so the accounts list can refresh its type choices. */
  onChanged: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Account types" width={480}>
      {open && <Editor onClose={onClose} onChanged={onChanged} />}
    </Dialog>
  );
}

// Rendered only while the dialog is open, so its state resets each time.
function Editor({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const [types, setTypes] = useState<AccountType[] | null>(null);
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/account-types");
    if (!res.ok) return setError("Failed to load the account types.");
    setTypes(await res.json());
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const failure = async (res: Response, fallback: string) => {
    if (res.status === 409) {
      const body = (await res.clone().json().catch(() => null)) as { error?: string } | null;
      return body?.error === "Account type is in use"
        ? "Bank accounts still use that type, so it cannot be deleted. Change their type first."
        : "That account type already exists.";
    }
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return body?.error ? `${body.error}.` : fallback;
  };
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return setError("Enter an account type name.");
    const res = await fetch("/api/account-types", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) return setError(await failure(res, "Could not add the account type."));
    setError("");
    setNewName("");
    await load();
    onChanged();
  };
  const startEdit = (t: AccountType) => {
    setEditingId(t.id);
    setDraft(t.name);
    setError("");
  };
  const cancelEdit = () => {
    setEditingId(null);
    setDraft("");
  };
  const saveEdit = async () => {
    const type = types?.find((t) => t.id === editingId);
    if (!type) return;
    const name = draft.trim();
    if (!name) return setError("Enter an account type name.");
    if (name === type.name) return cancelEdit();
    const res = await fetch(`/api/account-types/${type.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) return setError(await failure(res, "Could not rename the account type."));
    setError("");
    cancelEdit();
    await load();
    onChanged();
  };
  const remove = async (t: AccountType) => {
    if (t.uses > 0) return;
    if (!window.confirm(`Delete the account type "${t.name}"?`)) return;
    const res = await fetch(`/api/account-types/${t.id}`, { method: "DELETE" });
    if (!res.ok) return setError(await failure(res, "Could not delete the account type."));
    setError("");
    if (editingId === t.id) cancelEdit();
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

  return (
    <>
      <form onSubmit={add} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <input
          aria-label="New account type name"
          placeholder="New account type"
          value={newName}
          maxLength={100}
          onChange={(e) => setNewName(e.target.value)}
          style={{ flex: 1 }}
        />
        <button>Add</button>
      </form>
      {error && <p style={{ color: "var(--err)", margin: "0 0 8px" }}>{error}</p>}
      {types === null ? (
        <p>Loading…</p>
      ) : types.length === 0 ? (
        <p>No account types yet.</p>
      ) : (
        <div style={{ maxHeight: "50vh", overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left" }}>
                <th>Name</th>
                <th style={{ textAlign: "right" }}>Used by</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {types.map((t) =>
                editingId === t.id ? (
                  <tr key={t.id} style={{ background: "var(--edit)" }} onKeyDown={onEditKeyDown}>
                    <td>
                      <input
                        aria-label="Account type name"
                        autoFocus
                        value={draft}
                        maxLength={100}
                        style={{ width: "100%", boxSizing: "border-box" }}
                        onChange={(e) => setDraft(e.target.value)}
                      />
                    </td>
                    <td style={{ textAlign: "right" }}>{t.uses}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <button onClick={saveEdit}>Save</button> <button onClick={cancelEdit}>Cancel</button>
                    </td>
                  </tr>
                ) : (
                  <tr
                    key={t.id}
                    title={editingId === null ? "Click to rename" : undefined}
                    tabIndex={0}
                    style={{ cursor: editingId === null ? "pointer" : "default" }}
                    onClick={() => {
                      if (editingId === null) startEdit(t);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && e.target === e.currentTarget && editingId === null) startEdit(t);
                    }}
                  >
                    <td style={{ padding: "4px 0" }}>{t.name}</td>
                    <td style={{ textAlign: "right", color: "var(--muted)" }}>{t.uses}</td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        aria-label={`Delete ${t.name}`}
                        disabled={t.uses > 0}
                        title={t.uses > 0 ? `In use by ${t.uses} bank account(s), so it cannot be deleted` : undefined}
                        onClick={(e) => {
                          e.stopPropagation();
                          remove(t);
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
      <p style={{ fontSize: 13, color: "var(--muted)", margin: "10px 0 0" }}>
        Click a type to rename it. Enter saves, Esc cancels. A type that bank accounts use cannot be deleted.
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <button onClick={onClose}>Close</button>
      </div>
    </>
  );
}
