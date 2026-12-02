import { useEffect, useRef, type CSSProperties } from "react";
import { labelOf, type Unit } from "./period";

export const monthLabel = (key: string, unit: Unit = "month") => labelOf(key, unit);
export const fmt = (cents: number) => (cents / 100).toFixed(2);

// Future months use blue: dark blue for the month label, blue for the values.
export const PROJECTED_LABEL = "var(--fclabel)";
export const PROJECTED_VALUE = "var(--fc)";
// Negative cash in a future month: deep pink (readable on white, contrast about 4.8:1).
export const NEGATIVE_FUTURE_VALUE = "var(--fcneg)";

// The current month stands out: a light grey block with a thin, soft border (and slightly rounded
// corners) around its columns, from the month label down to the Total row.
export const NOW_BG = "var(--now)";
export const NOW_BORDER = "1px solid var(--nowb)";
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

// Column widths of the Expenses, Income and Cashflow tables (see MonthColumns): the same in all three.
export const FROZEN_W = 170;
export const COL_W = 112;
// The first column stays in place while the month columns scroll sideways. A long name is cut with an ellipsis.
export const frozen: CSSProperties = {
  position: "sticky",
  left: 0,
  zIndex: 1,
  background: "var(--card)",
  width: FROZEN_W,
  maxWidth: FROZEN_W,
  overflow: "hidden",
  textOverflow: "ellipsis",
  borderRight: "1px solid var(--colline)",
};
export const th = (align: "left" | "right", first = false, projected = false): CSSProperties => ({
  textAlign: align,
  padding: "6px 10px",
  borderBottom: "1px solid var(--line)",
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
  borderBottom: "1px solid var(--rowline)",
  whiteSpace: "nowrap",
  color: projected ? PROJECTED_VALUE : value !== undefined && value < 0 ? "var(--neg)" : undefined,
  ...(first ? frozen : {}),
});

// The Expenses, Income and Cashflow tables scroll together: because their columns line up (MonthColumns), one
// scroll position shows the same months in all of them.
const synced = new Set<HTMLElement>();
// The scrollLeft we set ourselves on a table: the scroll event it causes is not the user's, so it is ignored.
const echoes = new Map<HTMLElement, number>();
function onSyncedScroll(e: Event) {
  const src = e.currentTarget as HTMLElement;
  if (echoes.get(src) === src.scrollLeft) {
    echoes.delete(src);
    return;
  }
  echoes.delete(src);
  for (const other of synced) {
    if (other === src || other.scrollLeft === src.scrollLeft) continue;
    const before = other.scrollLeft;
    other.scrollLeft = src.scrollLeft;
    if (other.scrollLeft !== before) echoes.set(other, other.scrollLeft);
  }
}
function registerSyncedScroller(el: HTMLElement) {
  synced.add(el);
  el.addEventListener("scroll", onSyncedScroll, { passive: true });
  return () => {
    synced.delete(el);
    echoes.delete(el);
    el.removeEventListener("scroll", onSyncedScroll);
  };
}
/**
 * Scroll container ref that shows the current month by default, centered in the space right of
 * the frozen first column, with a few past and future months around it. It scrolls when the table
 * first appears and whenever the set of months changes, not on every reload, so the user's
 * position stays.
 */
export function useCenterOnMonth(currentMonth: string, hasRows: boolean, monthsKey: string) {
  const ref = useRef<HTMLDivElement>(null);
  // Scrolling this table scrolls the other month tables too, and the other way round.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return registerSyncedScroller(el);
  }, [hasRows]);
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
