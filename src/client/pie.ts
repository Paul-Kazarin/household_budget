import { t } from "./i18n";
/** One category (or other label) and the size of its amount in cents, always above zero. */
export type PieItem = { label: string; value: number };

export type PieSlice = {
  label: string;
  value: number;
  /** Share of the whole, 0 to 1. */
  share: number;
  color: string;
  /** Angles in radians, clockwise from 12 o'clock. */
  start: number;
  end: number;
  /** The categories behind a "smaller categories" slice; empty for a normal slice. */
  members: PieItem[];
};

export const PIE_COLORS = [
  "#4e79a7", "#f28e2b", "#e15759", "#76b7b2", "#59a14f", "#edc948",
  "#b07aa1", "#ff9da7", "#9c755f", "#bab0ac", "#1d6fe0", "#d81b7a",
];
/** The slice that holds the categories too small to show on their own. */
export const SMALL_COLOR = "#c5cbd3";
export const MAX_OWN_SLICES = 10;
export const MIN_SHARE = 0.02;

export type Pie = {
  total: number;
  slices: PieSlice[];
  /** Every category with the colour it has in the pie (grey when it sits in the "smaller" slice), biggest first. */
  legend: (PieItem & { share: number; color: string })[];
};

/**
 * Turns amounts into pie slices. The biggest categories get a slice each (at most 10, and only those with at
 * least 2% of the total). The rest are added up into one grey "Smaller categories" slice so the pie stays
 * readable. A single leftover category is not worth hiding, so it keeps its own slice.
 */
export function buildPie(input: PieItem[], maxOwn = MAX_OWN_SLICES, minShare = MIN_SHARE): Pie {
  const items = input
    .filter((i) => Number.isFinite(i.value) && i.value > 0)
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  const total = items.reduce((sum, i) => sum + i.value, 0);
  if (total === 0) return { total: 0, slices: [], legend: [] };

  let keep = 0;
  while (keep < items.length && keep < maxOwn && items[keep].value / total >= minShare) keep++;
  if (items.length - keep === 1) keep = items.length;
  const rest = items.slice(keep);

  const parts: { label: string; value: number; color: string; members: PieItem[] }[] = items
    .slice(0, keep)
    .map((i, k) => ({ label: i.label, value: i.value, color: PIE_COLORS[k % PIE_COLORS.length], members: [] }));
  if (rest.length > 0) {
    parts.push({
      label: t("Smaller categories ({n})", { n: rest.length }),
      value: rest.reduce((sum, i) => sum + i.value, 0),
      color: SMALL_COLOR,
      members: rest,
    });
  }
  let angle = 0;
  const slices: PieSlice[] = parts.map((p) => {
    const share = p.value / total;
    const start = angle;
    angle += share * 2 * Math.PI;
    return { ...p, share, start, end: angle };
  });
  const legend = items.map((i, k) => ({ ...i, share: i.value / total, color: k < keep ? PIE_COLORS[k % PIE_COLORS.length] : SMALL_COLOR }));
  return { total, slices, legend };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** SVG path of a slice, or null when it is the whole disc (draw a circle instead: an arc cannot start and end at one point). */
export function slicePath(cx: number, cy: number, r: number, start: number, end: number): string | null {
  if (end - start >= 2 * Math.PI - 1e-9) return null;
  const at = (a: number) => `${r2(cx + r * Math.sin(a))} ${r2(cy - r * Math.cos(a))}`;
  const large = end - start > Math.PI ? 1 : 0;
  return `M${cx} ${cy} L${at(start)} A${r} ${r} 0 ${large} 1 ${at(end)} Z`;
}

/** A share as text with one decimal, for example 38.5%. */
export const percent = (share: number) => `${(share * 100).toFixed(1)}%`;
