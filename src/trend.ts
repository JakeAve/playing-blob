import type { Census } from "./sim";

/**
 * The population so far, as an SVG path for a 46 by 20 box. At most a couple dozen points,
 * however long the game has been going.
 */
export function trendOf(history: Census[]) {
  const top = history.reduce((best, census) => Math.max(best, census.total), 1);
  const last = Math.min(24, history.length) - 1;
  // By time, not by place in the list: a resumed history is sparser early on.
  const start = history[0]!.time;
  const span = history.at(-1)!.time - start;
  let at = 0;
  const points = Array.from({ length: last + 1 }, (_, i) => {
    const along = last ? i / last : 0;
    while (at < history.length - 1 && history[at + 1]!.time <= start + along * span) at++;
    const { total } = history[at]!;
    return `${(along * 44 + 1).toFixed(1)} ${(18 - (total / top) * 16).toFixed(1)}`;
  });
  return `M${points.join("L")}`;
}
