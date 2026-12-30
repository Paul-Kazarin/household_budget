import { useState, type CSSProperties, type ReactNode } from "react";
import { t } from "./i18n";

/**
 * Collapsible sections. Every section's title is a button that opens and closes it. The choice is remembered in this
 * browser; until a section has been opened or closed by hand it follows DEFAULT_OPEN. A closed section is not
 * rendered at all (only its title), so it costs nothing, and it starts fresh (scrolled to the current month, and so
 * on) when it is opened.
 */
export const DEFAULT_OPEN: Record<string, boolean> = {
  "cash-accounts": true,
  "add-transactions": true,
  "account-flow": true,
  "expenses-income-and-cashflow": true,
  "earnings-income-net": true, // the only section of the Earnings tab
  "spending-recurring-payments": true, // the table section of the Spendings tab
  // The other tabs: an entry form section on top and a table section under it, all open the first time.
  "add-income-source": true,
  "add-a-recurring-payment": true,
  "add-a-category": true,
  "expenses-categories": true,
  "add-a-bank-account": true,
  "bank-accounts": true,
  "add-a-loan": true,
  "loans-info": true,
};
const KEY = "sectionsOpen";
/** "Cash accounts" -> "cash-accounts", "Earnings - Income (Net)" -> "earnings-income-net". */
export const sectionId = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

function saved(): Record<string, boolean> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

/** Whether a section is open (what was chosen in this browser, else the default: closed unless in DEFAULT_OPEN). */
export function useSection(title: string): { id: string; open: boolean; toggle: () => void } {
  const id = sectionId(title);
  const [open, setOpen] = useState<boolean>(() => saved()[id] ?? DEFAULT_OPEN[id] ?? false);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...saved(), [id]: next }));
    } catch {
      /* private mode: the choice just is not kept */
    }
  };
  return { id, open, toggle };
}

/** The section's heading: a button with an arrow that opens and closes it. */
export function SectionTitle({
  id,
  open,
  onToggle,
  children,
  style,
  extra,
}: {
  id: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  /** The heading's own margins; the space under it is dropped while the section is closed. */
  style?: CSSProperties;
  /** Shown right of the title, outside the toggle button (for example a dropdown). */
  extra?: ReactNode;
}) {
  return (
    <h2 style={{ ...style, ...(open ? {} : { marginBottom: 0 }) }}>
      <button
        type="button"
        data-section-toggle={id}
        aria-expanded={open}
        title={open ? t("Click to collapse") : t("Click to expand")}
        onClick={onToggle}
        style={{ all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "baseline", gap: 8 }}
      >
        <span aria-hidden="true" style={{ fontSize: "0.6em", width: "1em", color: "var(--muted)" }}>
          {open ? "▼" : "▶"}
        </span>
        <span>{children}</span>
      </button>
      {extra}
    </h2>
  );
}
