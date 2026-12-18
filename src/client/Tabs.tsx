import { useEffect, useState } from "react";
import { Dashboard } from "./App";
import { LANGUAGES, lang, setLang, t, type Lang } from "./i18n";
import { Earnings } from "./Earnings";
import { BANK_ACCOUNTS, CATEGORIES, ListPage } from "./EditListDialog";
import { LoansInfo } from "./LoansInfo";
import { Spendings } from "./Spendings";
import { THEMES, applyTheme, loadTheme, type ThemeId } from "./themes";

/** The page's tabs. Each one but the Dashboard holds its own sections. */
export const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "earnings", label: "Earnings" },
  { id: "spendings", label: "Spendings" },
  { id: "expenses-categories", label: "Expenses Categories" },
  { id: "bank-accounts", label: "Bank Accounts" },
  { id: "loans-info", label: "Loans Info" },
  { id: "user-guide", label: "User Guide" },
] as const;
type TabId = (typeof TABS)[number]["id"];

// The chosen tab is kept in the address (#earnings), so a reload or the back button returns to it.
const fromHash = (): TabId => TABS.find((t) => `#${t.id}` === window.location.hash)?.id ?? "dashboard";

/** The language list (English, Русский). Choosing one saves it and reloads the page. */
function LanguageSelect() {
  return (
    <select aria-label={t("Language")} title={t("Language")} value={lang} style={{ fontSize: 12 }} onChange={(e) => setLang(e.target.value as Lang)}>
      {LANGUAGES.map((l) => (
        <option key={l.id} value={l.id}>
          {l.label}
        </option>
      ))}
    </select>
  );
}
export function App() {
  const [tab, setTab] = useState<TabId>(fromHash);
  const [me, setMe] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeId>(loadTheme);
  // A new person is refused when the database already holds as many people as it may (see MAX_USERS in the Worker).
  const [full, setFull] = useState(false);
  useEffect(() => {
    fetch("/api/me")
      .then((r): Promise<{ email: string } | null> => {
        if (r.status === 503) setFull(true);
        return r.ok ? r.json() : Promise.resolve(null);
      })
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
  if (full) {
    return (
      <div style={{ fontFamily: "sans-serif", maxWidth: 560, margin: "18vh auto", padding: 24, textAlign: "center" }} role="alert">
        <h1 style={{ fontSize: 26 }}>{t("Sign-ups are full right now")}</h1>
        <p>{t("This app cannot take new people at the moment. Please try again later.")}</p>
        <p>
          <a href="/?home" style={{ color: "var(--link)" }}>{t("Back to the front page")}</a>
        </p>
        <p>
          <LanguageSelect />
        </p>
      </div>
    );
  }
  return (
    <div style={{ fontFamily: "sans-serif", ...(tab === "user-guide" ? { height: "calc(100vh - 16px)", display: "flex", flexDirection: "column" } : {}) }}>
      <div role="tablist" aria-label={t("Pages")} style={{
          display: "flex",
          flexWrap: "wrap", // when the tabs and the corner do not fit side by side (long Russian names), the corner moves to its own row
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
        {TABS.map((tb) => {
          const active = tb.id === tab;
          return (
            <button
              key={tb.id}
              role="tab"
              type="button"
              id={`tab-${tb.id}`}
              data-tab={tb.id}
              aria-selected={active}
              aria-controls="tab-panel"
              onClick={() => choose(tb.id)}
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
              {t(tb.label)}
            </button>
          );
        })}
        {/* Top right corner of the page, whatever the tab. The theme and language lists are always there, even before the
            signed-in user is known, so there is always a way to change the language. */}
        <span data-account style={{ marginLeft: "auto", alignSelf: "center", fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap", paddingBottom: 4, paddingTop: 2 }}>
          {me && (
            <>
              {t("Signed in as")} <strong>{me}</strong> ·{" "}
              <a href="/cdn-cgi/access/logout" style={{ color: "var(--link)" }}>
                {t("Sign out")}
              </a>{" "}
              ·{" "}
            </>
          )}
          <select
            aria-label={t("Colour theme")}
            title={t("Colour theme")}
            value={theme}
            style={{ fontSize: 12 }}
            onChange={(e) => {
              const id = e.target.value as ThemeId;
              setTheme(id);
              applyTheme(id);
            }}
          >
            {THEMES.map((th) => (
              <option key={th.id} value={th.id}>
                {t(th.label)}
              </option>
            ))}
          </select>{" "}
          <LanguageSelect />
        </span>
      </div>
      <div role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`} style={tab === "user-guide" ? { flex: 1, minHeight: 0 } : undefined}>
        {tab === "dashboard" ? (
          <Dashboard />
        ) : tab === "earnings" ? (
          <Earnings />
        ) : tab === "spendings" ? (
          <Spendings />
        ) : tab === "expenses-categories" ? (
          <ListPage config={CATEGORIES} />
        ) : tab === "bank-accounts" ? (
          <ListPage config={BANK_ACCOUNTS} />
        ) : tab === "loans-info" ? (
          <LoansInfo />
        ) : tab === "user-guide" ? (
          // The guide is its own page (it keeps its own light colours); it fills the space under the tabs and scrolls inside.
          <iframe title={t("User guide")} src={lang === "ru" ? "/user-guide.ru.html" : "/user-guide.html"} data-user-guide style={{ display: "block", width: "100%", height: "100%", border: 0, background: "#fff" }} />
        ) : (
          <div data-empty-tab={tab} style={{ minHeight: "60vh", background: "var(--page)" }} />
        )}
      </div>
    </div>
  );
}
