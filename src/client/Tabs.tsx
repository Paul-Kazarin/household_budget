import { useEffect, useState } from "react";
import { Dashboard } from "./App";
import { Earnings } from "./Earnings";
import { LoansInfo } from "./LoansInfo";
import { Spendings } from "./Spendings";
import { THEMES, applyTheme, loadTheme, type ThemeId } from "./themes";

/** The page's tabs. Each one but the Dashboard holds its own sections. */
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
  const [me, setMe] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeId>(loadTheme);
  useEffect(() => {
    fetch("/api/me")
      .then((r): Promise<{ email: string } | null> => (r.ok ? r.json() : Promise.resolve(null)))
      .then((d) => setMe(d?.email ?? null))
      .catch(() => setMe(null));
  }, []);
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
    <div style={{ fontFamily: "sans-serif", ...(tab === "user-guide" ? { height: "calc(100vh - 16px)", display: "flex", flexDirection: "column" } : {}) }}>
      <div role="tablist" aria-label="Pages" style={{
          display: "flex",
          alignItems: "flex-end",
          gap: 4,
          // The tab bar stays at the top while the page scrolls. It reaches over the page's 8px margin on top and at the
          // sides, so nothing shows around it.
          position: "sticky",
          top: 0,
          zIndex: 10,
          margin: "-8px -8px 0",
          padding: "14px 24px 0",
          borderBottom: "1px solid var(--border)",
          background: "var(--card)",
        }}>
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
        {/* Top right corner of the page, whatever the tab */}
        {me && (
          <span data-account style={{ marginLeft: "auto", alignSelf: "center", fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap", paddingBottom: 4 }}>
            Signed in as <strong>{me}</strong> ·{" "}
            <a href="/cdn-cgi/access/logout" style={{ color: "var(--link)" }}>
              Sign out
            </a>{" "}
            ·{" "}
            <select
              aria-label="Colour theme"
              title="Colour theme"
              value={theme}
              style={{ fontSize: 12 }}
              onChange={(e) => {
                const id = e.target.value as ThemeId;
                setTheme(id);
                applyTheme(id);
              }}
            >
              {THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </span>
        )}
      </div>
      <div role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`} style={tab === "user-guide" ? { flex: 1, minHeight: 0 } : undefined}>
        {tab === "dashboard" ? (
          <Dashboard />
        ) : tab === "earnings" ? (
          <Earnings />
        ) : tab === "spendings" ? (
          <Spendings />
        ) : tab === "loans-info" ? (
          <LoansInfo />
        ) : tab === "user-guide" ? (
          // The guide is its own page (it keeps its own light colours); it fills the space under the tabs and scrolls inside.
          <iframe title="User guide" src="/user-guide.html" data-user-guide style={{ display: "block", width: "100%", height: "100%", border: 0, background: "#fff" }} />
        ) : (
          <div data-empty-tab={tab} style={{ minHeight: "60vh", background: "var(--page)" }} />
        )}
      </div>
    </div>
  );
}
