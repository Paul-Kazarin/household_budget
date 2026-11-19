export type ChartPoint = { month: string; value: number }; // value in cents

export type ChartLayout = {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
};

export type Chart = {
  ticks: number[]; // y axis values, ascending
  tickYs: number[]; // y position of each tick
  domain: [number, number];
  zeroY: number;
  plot: { x0: number; x1: number; y0: number; y1: number }; // y0 = top, y1 = bottom
  points: { month: string; value: number; x: number; y: number }[];
  line: string; // SVG path of the line
  area: string; // SVG path of the area between the line and zero
  xLabelIndexes: number[]; // which points get a month label
};

/** Round tick values (multiples of 1, 2 or 5 times a power of ten) covering [min, max]. */
export function niceTicks(min: number, max: number, target = 5): number[] {
  if (min === max) {
    const pad = Math.abs(min) || 100;
    min -= pad;
    max += pad;
  }
  const rawStep = (max - min) / Math.max(1, target - 1);
  const mag = 10 ** Math.floor(Math.log10(rawStep));
  const norm = rawStep / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 2; v += step) ticks.push(Math.round(v));
  return ticks;
}

/** Which points get an x-axis label: the first, the last, and evenly spaced ones between. */
export function labelIndexes(count: number, maxLabels = 8): number[] {
  if (count <= 0) return [];
  if (count <= maxLabels) return [...Array(count).keys()];
  const step = Math.ceil((count - 1) / (maxLabels - 1));
  const out: number[] = [];
  for (let i = 0; i < count - 1; i += step) out.push(i);
  // keep the last label only if it does not crowd the previous one
  if (count - 1 - out[out.length - 1] >= step / 2) out.push(count - 1);
  else out[out.length - 1] = count - 1;
  return out;
}

export function buildChart(data: ChartPoint[], layout: ChartLayout): Chart {
  const values = data.map((d) => d.value);
  const ticks = niceTicks(Math.min(0, ...values), Math.max(0, ...values));
  const domain: [number, number] = [ticks[0], ticks[ticks.length - 1]];
  const plot = {
    x0: layout.left,
    x1: layout.width - layout.right,
    y0: layout.top,
    y1: layout.height - layout.bottom,
  };
  const span = domain[1] - domain[0] || 1;
  const yOf = (v: number) => plot.y0 + (1 - (v - domain[0]) / span) * (plot.y1 - plot.y0);
  const xOf = (i: number) =>
    data.length === 1 ? (plot.x0 + plot.x1) / 2 : plot.x0 + (i / (data.length - 1)) * (plot.x1 - plot.x0);
  const points = data.map((d, i) => ({ ...d, x: xOf(i), y: yOf(d.value) }));
  const zeroY = yOf(0);
  const f = (n: number) => Math.round(n * 100) / 100;
  const line = points.map((p, i) => `${i === 0 ? "M" : "L"}${f(p.x)} ${f(p.y)}`).join(" ");
  const area = points.length
    ? `${line} L${f(points[points.length - 1].x)} ${f(zeroY)} L${f(points[0].x)} ${f(zeroY)} Z`
    : "";
  return {
    ticks,
    tickYs: ticks.map(yOf),
    domain,
    zeroY,
    plot,
    points,
    line,
    area,
    xLabelIndexes: labelIndexes(points.length),
  };
}
