import type { CSSProperties } from "react";

/** The look of the buttons in the page header (Categories, Bank accounts, User guide). */
export const headerButtonStyle: CSSProperties = {
  display: "inline-block",
  padding: "1px 8px",
  border: "1px solid var(--btn-border)",
  borderRadius: 3,
  background: "var(--btn-bg)",
  font: "inherit",
  fontSize: 13.3333,
  color: "var(--btn-text)",
  textDecoration: "none",
  cursor: "pointer",
};
