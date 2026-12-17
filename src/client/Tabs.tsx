import { useEffect, useState } from "react";
import { Dashboard } from "./App";

/** The page's tabs. Only the Dashboard has content so far; the others are empty for now. */
export const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "earnings", label: "Earnings" },
  { id: "spendings", label: "Spendings" },
  { id: "loans-info", label: "Loans Info" },
  { id: "user-guide", label: "User Guide" },
] as const;
type TabId = (typeof TABS)[number]["id"];

// The chosen tab is kept in the address (#earnings), so a reload or the back button returns to it.
const fromHash = (): TabId => TABS.find((t) => `#${t.id}` === window.location.hash)?.id ?? "dashboard";

export function App() {
  const [tab, setTab] = useState<TabId>(fromHash);
  useEffect(() => {
    const onHash = () => setTab(fromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const choose = (id: TabId) => {
    window.location.hash = id === "dashboard" ? "" : id;
    if (id === "dashboard") history.replaceState(null, "", window.location.pathname + window.location.search);
    setTab(id);
  };
  return (
    <div style={{ fontFamily: "sans-serif" }}>
      <div role="tablist" aria-label="Pages" style={{ display: "flex", gap: 4, padding: "6px 16px 0", borderBottom: "1px solid var(--border)", background: "var(--card)" }}>
        {TABS.map((t) => {
          const active = t.id === tab;
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              id={`tab-${t.id}`}
              data-tab={t.id}
              aria-selected={active}
              aria-controls="tab-panel"
              onClick={() => choose(t.id)}
              style={{
                font: "inherit",
                fontSize: 14,
                padding: "7px 16px",
                cursor: "pointer",
                background: active ? "var(--page)" : "transparent",
                color: active ? "var(--text)" : "var(--muted)",
                fontWeight: active ? 600 : 400,
                border: "1px solid " + (active ? "var(--border)" : "transparent"),
                borderBottom: active ? "1px solid var(--page)" : "1px solid transparent",
                borderRadius: "6px 6px 0 0",
                marginBottom: -1,
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`}>
        {tab === "dashboard" ? <Dashboard /> : <div data-empty-tab={tab} style={{ minHeight: "60vh", background: "var(--page)" }} />}
      </div>
    </div>
  );
}
