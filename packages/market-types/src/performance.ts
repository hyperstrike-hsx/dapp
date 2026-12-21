import type { IndexPoint } from "./indicative";

export const WINDOWS = [
  "1H",
  "24H",
  "7D",
  "30D",
  "90D",
  "YTD",
  "1Y",
  "ALL",
] as const;
export type IndexWindow = (typeof WINDOWS)[number];
const day = 86400;
export function windowStart(end: number, period: IndexWindow) {
  const d = new Date(end * 1000);
  switch (period) {
    case "ALL":
      return 0;
    case "YTD":
      return Date.UTC(d.getUTCFullYear(), 0, 1) / 1000;
    case "1Y": {
      const month = d.getUTCMonth();
      d.setUTCFullYear(d.getUTCFullYear() - 1);
      if (month !== d.getUTCMonth()) d.setUTCDate(0); // leap day
      return d.getTime() / 1000;
    }
    default:
      return end - parseInt(period) * (period.endsWith("H") ? 3600 : day);
  }
}
/** Last observation at or before the boundary. Never shorten an unavailable window. */
export function performanceWindow(
  history: readonly IndexPoint[],
  period: IndexWindow,
) {
  const last = history.at(-1);
  if (!last) return { start: 0, first: 0, change: null };
  const start =
    period === "ALL"
      ? history[0].observedAt
      : windowStart(last.observedAt, period);
  let lo = 0,
    hi = history.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (history[mid].observedAt <= start) lo = mid + 1;
    else hi = mid;
  }
  const base = history[lo - 1];
  const tolerance = last.observedAt - start >= 90 * day ? 3600 : 900;
  const valid =
    base &&
    base.value > 0 &&
    base !== last &&
    start - base.observedAt <= tolerance;
  return {
    start,
    first: valid ? lo - 1 : lo,
    change: valid ? (last.value / base.value - 1) * 100 : null,
  };
}
