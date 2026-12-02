import type { CSSProperties } from "react";

// Shared look for the page's sections: a white card on a light gray panel.
export const PANEL_BG = "var(--page)";

export const cardStyle: CSSProperties = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
  padding: 12,
};

export const panelStyle: CSSProperties = {
  minWidth: 0, // lets wide tables scroll inside their half instead of stretching it
  padding: "1rem",
  background: PANEL_BG,
  display: "flex",
  flexDirection: "column",
  gap: 24,
  alignItems: "stretch",
};
