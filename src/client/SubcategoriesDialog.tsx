import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { Dialog } from "./Dialog";
import { CategoryFlowDialog, type FlowTarget } from "./CategoryFlowDialog";
import { t } from "./i18n";

type Sub = { id: number; category_id: number; name: string };

/** Add, rename and delete the subcategories of one category. */
export function SubcategoriesDialog({
  category,
  onClose,
  onChanged,
}: {
  category: { id: number; name: string } | null;
  onClose: () => void;
  /** Called after any add, rename or delete so the category list can refresh its counts. */
  onChanged: () => void;
}) {
  return (
    <Dialog open={category !== null} onClose={onClose} title={category ? `${category.name} · ${t("subcategories")}` : ""} width={480}>
      {category && <Editor category={category} onClose={onClose} onChanged={onChanged} />}
    </Dialog>
  );
}

// Rendered only while the dialog is open, so its state resets each time.
function Editor({
  category,
  onClose,
  onChanged,
}: {
  category: { id: number; name: string };
  onClose: () => void;
  onChanged: () => void;
}) {
  const [subs, setSubs] = useState<Sub[] | null>(null);
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [detailsOf, setDetailsOf] = useState<FlowTarget | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/categories/${category.id}/subcategories`);
    if (!res.ok) return setError(t("Failed to load the subcategories."));
    setSubs(await res.json());
  }, [category.id]);
  useEffect(() => {
    load();
  }, [load]);

  const failure = async (res: Response, fallback: string) => {
    if (res.status === 409) return t("That subcategory already exists.");
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    return body?.error ? `${t(body.error)}.` : fallback;
  };
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return setError(t("Enter a subcategory name."));
    const res = await fetch(`/api/categories/${category.id}/subcategories`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) return setError(await failure(res, t("Could not add the subcategory.")));
    setError("");
    setNewName("");
    await load();
    onChanged();
  };
  const startEdit = (s: Sub) => {
    setEditingId(s.id);
    setDraft(s.name);
    setError("");
  };
  const cancelEdit = () => {
    setEditingId(null);
    setDraft("");
  };
  const saveEdit = async () => {
    const sub = subs?.find((s) => s.id === editingId);
    if (!sub) return;
    const name = draft.trim();
    if (!name) return setError(t("Enter a subcategory name."));
    if (name === sub.name) return cancelEdit();
    const res = await fetch(`/api/subcategories/${sub.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) return setError(await failure(res, t("Could not rename the subcategory.")));
    setError("");
    cancelEdit();
    await load();
    onChanged();
  };
  const remove = async (s: Sub) => {
    if (!window.confirm(t("Delete the subcategory \"{name}\"?", { name: s.name }))) return;
    const res = await fetch(`/api/subcategories/${s.id}`, { method: "DELETE" });
    if (!res.ok) return setError(await failure(res, t("Could not delete the subcategory.")));
    setError("");
    if (editingId === s.id) cancelEdit();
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
          aria-label={t("New subcategory name")}
          placeholder={t("New subcategory")}
          value={newName}
          maxLength={100}
          onChange={(e) => setNewName(e.target.value)}
          style={{ flex: 1 }}
        />
        <button>{t("Add")}</button>
      </form>
      {error && <p style={{ color: "var(--err)", margin: "0 0 8px" }}>{error}</p>}
      {subs === null ? (
        <p>{t("Loading…")}</p>
      ) : subs.length === 0 ? (
        <p>{t("No subcategories yet.")}</p>
      ) : (
        <div style={{ maxHeight: "50vh", overflow: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <tbody>
              {subs.map((s) =>
                editingId === s.id ? (
                  <tr key={s.id} style={{ background: "var(--edit)" }} onKeyDown={onEditKeyDown}>
                    <td>
                      <input
                        aria-label={t("Subcategory name")}
                        autoFocus
                        value={draft}
                        maxLength={100}
                        style={{ width: "100%", boxSizing: "border-box" }}
                        onChange={(e) => setDraft(e.target.value)}
                      />
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <button onClick={saveEdit}>{t("Save")}</button> <button onClick={cancelEdit}>{t("Cancel")}</button>
                    </td>
                  </tr>
                ) : (
                  <tr
                    key={s.id}
                    title={editingId === null ? t("Click to rename") : undefined}
                    tabIndex={0}
                    style={{ cursor: editingId === null ? "pointer" : "default" }}
                    onClick={() => {
                      if (editingId === null) startEdit(s);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && e.target === e.currentTarget && editingId === null) startEdit(s);
                    }}
                  >
                    <td style={{ padding: "4px 0" }}>{s.name}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <button
                        aria-label={t("Details {name}", { name: s.name })}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDetailsOf({
                            categoryId: category.id,
                            categoryName: category.name,
                            subcategoryId: s.id,
                            subcategoryName: s.name,
                          });
                        }}
                      >
                        {t("Details")}
                      </button>{" "}
                      <button
                        aria-label={t("Delete {name}", { name: s.name })}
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
          </table>
        </div>
      )}
      <p style={{ fontSize: 13, color: "var(--muted)", margin: "10px 0 0" }}>
        {t("Click a subcategory to rename it. Enter saves, Esc cancels.")}
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <button onClick={onClose}>{t("Close")}</button>
      </div>
      <CategoryFlowDialog target={detailsOf} onClose={() => setDetailsOf(null)} />
    </>
  );
}
