import { useEffect, useRef, type CSSProperties } from "react";

export const monthLabel = (m: string) =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export const fmt = (cents: number) => (cents / 100).toFixed(2);

// Future months use blue: dark blue for the month label, blue for the values.
export const PROJECTED_LABEL = "#0b2a6f";
export const PROJECTED_VALUE = "#1d6fe0";
// Negative cash in a future month: deep pink (readable on white, contrast about 4.8:1).
export const NEGATIVE_FUTURE_VALUE = "#d81b7a";

// The current month stands out: a light grey block with a thin, soft border (and slightly rounded
// corners) around its columns, from the month label down to the Total row.
export const NOW_BG = "#eef0f2";
export const NOW_BORDER = "1px solid #c5cbd3";
const NOW_RADIUS = 6;

/** Style for a cell of the highlighted block. `side` is the block edge the cell touches. */
export const nowCell = (
  side: "left" | "right",
  edge?: "top" | "bottom"
): CSSProperties => ({
  background: NOW_BG,
  ...(side === "left" ? { borderLeft: NOW_BORDER } : { borderRight: NOW_BORDER }),
  ...(edge === "top"
    ? {
        borderTop: NOW_BORDER,
        ...(side === "left" ? { borderTopLeftRadius: NOW_RADIUS } : { borderTopRightRadius: NOW_RADIUS }),
      }
    : {}),
  ...(edge === "bottom"
    ? {
        borderBottom: NOW_BORDER,
        ...(side === "left"
          ? { borderBottomLeftRadius: NOW_RADIUS }
          : { borderBottomRightRadius: NOW_RADIUS }),
      }
    : {}),
});

// The first column stays in place while the month columns scroll sideways.
export const frozen: CSSProperties = {
  position: "sticky",
  left: 0,
  zIndex: 1,
  background: "white",
  minWidth: 150,
  borderRight: "1px solid #ccc",
};
export const th = (align: "left" | "right", first = false, projected = false): CSSProperties => ({
  textAlign: align,
  padding: "6px 10px",
  borderBottom: "1px solid #999",
  whiteSpace: "nowrap",
  minWidth: first ? undefined : 90,
  color: projected ? PROJECTED_LABEL : undefined,
  ...(first ? frozen : {}),
});
export const td = (
  align: "left" | "right",
  value?: number,
  first = false,
  projected = false
): CSSProperties => ({
  textAlign: align,
  padding: "4px 10px",
  borderBottom: "1px solid #eee",
  whiteSpace: "nowrap",
  color: projected ? PROJECTED_VALUE : value !== undefined && value < 0 ? "#b00020" : undefined,
  ...(first ? frozen : {}),
});

/**
 * Scroll container ref that shows the current month by default, centered in the space right of
 * the frozen first column, with a few past and future months around it. It scrolls when the table
 * first appears and whenever the set of months changes, not on every reload, so the user's
 * position stays.
 */
export function useCenterOnMonth(currentMonth: string, hasRows: boolean, monthsKey: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const th = el.querySelector<HTMLElement>(`th[data-month="${currentMonth}"]`);
    if (!th) {
      el.scrollLeft = el.scrollWidth;
      return;
    }
    const frozenWidth = el.querySelector<HTMLElement>("th")?.offsetWidth ?? 0;
    const monthCenter = th.offsetLeft + th.offsetWidth / 2;
    el.scrollLeft = Math.max(0, monthCenter - (frozenWidth + (el.clientWidth - frozenWidth) / 2));
  }, [hasRows, monthsKey, currentMonth]);
  return ref;
}
