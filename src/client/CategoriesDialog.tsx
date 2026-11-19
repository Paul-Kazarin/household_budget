import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { Dialog } from "./Dialog";

type Row = { id: number; name: string; uses: number };

async function errorMessage(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  if (res.status === 409) return "That category already exists.";
  return body?.error ? `${body.error}.` : fallback;
}

export function CategoriesDialog({
  open,
  onClose,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  /** Called after any add, rename or delete so the page can reload its tables. */
  onChanged: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Edit categories" width={560}>
      <CategoriesEditor onClose={onClose} onChanged={onChanged} />
    </Dialog>
  );
}

// Rendered only while the dialog is open, so its state resets each time.
function CategoriesEditor({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/categories");
    if (!res.ok) return setError("Failed to load categories.");
    setRows(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return setError("Enter a category name.");
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) return setError(await errorMessage(res, "Could not add the category."));
    setError("");
    setNewName("");
    await load();
    onChanged();
  };

  const startEdit = (r: Row) => {
    setEditingId(r.id);
    setDraft(r.name);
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
    if (!name) return setError("Enter a category name.");
    if (name === row.name) return cancelEdit();
    const res = await fetch(`/api/categories/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) return setError(await errorMessage(res, "Could not rename the category."));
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
    const effect =
      r.uses > 0
        ? `${r.uses} transaction, payment or income item(s) use it and will become Uncategorized.`
        : "Nothing uses it.";
    if (!window.confirm(`Delete the category "${r.name}"? ${effect}`)) return;
    const res = await fetch(`/api/categories/${r.id}`, { method: "DELETE" });
    if (!res.ok) return setError("Could not delete the category.");
    setError("");
    if (editingId === r.id) cancelEdit();
    await load();
    onChanged();
  };

  return (
    <>
      <form onSubmit={add} style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <input
          aria-label="New category name"
          placeholder="New category"
          value={newName}
          maxLength={100}
          onChange={(e) => setNewName(e.target.value)}
          style={{ flex: 1 }}
        />
        <button>Add</button>
      </form>
      {error && <p style={{ color: "crimson", margin: "0 0 8px" }}>{error}</p>}
      {rows === null ? (
        <p>Loading…</p>
      ) : rows.length === 0 ? (
        <p>No categories yet.</p>
      ) : (
        <div style={{ maxHeight: "50vh", overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ textAlign: "left", position: "sticky", top: 0, background: "white" }}>
                <th>Name</th>
                <th style={{ textAlign: "right" }}>Used by</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) =>
                editingId === r.id ? (
                  <tr key={r.id} style={{ background: "#eef4ff" }} onKeyDown={onEditKeyDown}>
                    <td>
                      <input
                        aria-label="Category name"
                        autoFocus
                        value={draft}
                        maxLength={100}
                        style={{ width: "100%", boxSizing: "border-box" }}
                        onChange={(e) => setDraft(e.target.value)}
                      />
                    </td>
                    <td style={{ textAlign: "right" }}>{r.uses}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <button onClick={saveEdit}>Save</button> <button onClick={cancelEdit}>Cancel</button>
                    </td>
                  </tr>
                ) : (
                  <tr
                    key={r.id}
                    title={editingId === null ? "Click to rename" : undefined}
                    tabIndex={0}
                    style={{ cursor: editingId === null ? "pointer" : "default" }}
                    onClick={() => {
                      if (editingId === null) startEdit(r);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && e.target === e.currentTarget && editingId === null) startEdit(r);
                    }}
                  >
                    <td style={{ padding: "4px 0" }}>{r.name}</td>
                    <td style={{ textAlign: "right", color: "#555" }}>{r.uses}</td>
                    <td style={{ textAlign: "right" }}>
                      <button
                        aria-label={`Delete ${r.name}`}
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
      <p style={{ fontSize: 13, color: "#555", margin: "10px 0 0" }}>
        Click a category to rename it. Enter saves, Esc cancels. Deleting a category keeps its items and
        makes them Uncategorized.
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <button onClick={onClose}>Close</button>
      </div>
    </>
  );
}
