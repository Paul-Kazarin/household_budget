import { useState } from "react";

export type Account = { id: number; name: string };

const ADD_NEW = "__new";

// Dropdown of bank accounts with an "Add new account…" option.
export function AccountSelect({
  accounts,
  value,
  onChange,
  onCreated,
}: {
  accounts: Account[];
  value: number | null;
  onChange: (id: number | null) => void;
  onCreated: () => Promise<void> | void;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  const create = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError("Enter an account name.");
    const res = await fetch("/api/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
    if (res.status === 409) return setError("That account already exists.");
    if (!res.ok) return setError("Could not add account.");
    const created = (await res.json()) as Account;
    await onCreated();
    onChange(created.id);
    setAdding(false);
    setName("");
    setError("");
  };

  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <select
        aria-label="Bank account"
        required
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
        <option value="">Select bank account</option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>{a.name}</option>
        ))}
        <option value={ADD_NEW}>Add new account…</option>
      </select>
      {adding && (
        <>
          <input
            aria-label="New bank account name"
            value={name}
            maxLength={100}
            placeholder="Account name"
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
      {error && <span style={{ color: "crimson" }}>{error}</span>}
    </span>
  );
}
