import type { Progress } from "./results.ts";

// Compare adjacent well-sampled levels only, within one input mode.
export function compareLevels(rows: Progress[], six: boolean) {
  const buckets = new Map<
    number,
    { level: number; plays: number; clears: number; charts: number }
  >();
  for (const p of rows) {
    if (p.six !== six || !p.rating || p.plays < 1) continue;
    const g = buckets.get(p.rating) ?? {
      level: p.rating,
      plays: 0,
      clears: 0,
      charts: 0,
    };
    g.plays += p.plays;
    g.clears += p.clears;
    g.charts++;
    buckets.set(p.rating, g);
  }
  const groups = [...buckets.values()].sort((a, b) => a.level - b.level);
  const ready = groups.filter((g) => g.charts >= 2 && g.plays >= 5);
  const reversals: string[] = [];
  for (let i = 1; i < ready.length; i++) {
    const a = ready[i - 1],
      b = ready[i];
    if (b.clears / b.plays > a.clears / a.plays)
      reversals.push("Lv." + a.level + " → " + b.level);
  }
  return { groups, pairs: Math.max(0, ready.length - 1), reversals };
}
