import { useState } from "react";
import type { Category } from "./ImportDialogs";

const ADD_NEW = "__new";

// Optional category dropdown with an "Add new category…" option.
export function CategorySelect({
  categories,
  value,
  onChange,
  onCreated,
}: {
  categories: Category[];
  value: number | null;
  onChange: (id: number | null) => void;
  onCreated: () => Promise<void> | void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  const create = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError("Enter a category name.");
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
    if (res.status === 409) return setError("That category already exists.");
    if (!res.ok) return setError("Could not add category.");
    const created = (await res.json()) as Category;
    await onCreated();
    onChange(created.id);
    setAdding(false);
    setName("");
    setError("");
  };

  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <select
        aria-label="Category"
        value={adding ? ADD_NEW : (value ?? "")}
        onChange={(e) => {
          const v = e.target.value;
          if (v === ADD_NEW) {
            setAdding(true);
            return;
          }
          setAdding(false);
          setError("");
          onChange(v ? Number(v) : null);
        }}
      >
        <option value="">Uncategorized</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
        <option value={ADD_NEW}>Add new category…</option>
      </select>
      {adding && (
        <>
          <input
            aria-label="New category name"
            value={name}
            maxLength={100}
            placeholder="Category name"
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                create();
              }
            }}
          />
          <button type="button" onClick={create}>Add</button>
        </>
      )}
      {error && <span style={{ color: "var(--err)" }}>{error}</span>}
    </span>
  );
}
