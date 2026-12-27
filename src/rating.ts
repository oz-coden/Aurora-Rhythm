import type { Note } from "./rules.ts";

// The scale estimates physical input load on the seven-key layout. It does
// not use difficulty names, chart metadata, editor colors or player results.
type Strike = {
  time: number;
  lane: number;
  width: number;
  hold: number;
  release: boolean;
};
type Row = { time: number; weight: number; heads: number };
export const windowMs = 2000;
function busiest(rows: Row[], span: number) {
  let best = 0,
    start = 0,
    heads = 0;
  let right = 0,
    sum = 0,
    count = 0;
  for (const row of rows) {
    while (right < rows.length && rows[right].time < row.time + span) {
      sum += rows[right].weight;
      count += rows[right].heads;
      right++;
    }
    // Prefer the first window on ties, including floating-point roundoff.
    if (sum > best + 1e-7) {
      best = sum;
      start = row.time;
      heads = count;
    }
    sum -= row.weight;
    count -= row.heads;
  }
  return { start, load: best, heads };
}

export function estimateLevel(notes: Note[]) {
  if (!notes.length) return null;
  const strikes: Strike[] = [];
  for (const n of notes) {
    strikes.push({
      time: n.time,
      lane: n.lane,
      width: n.width,
      hold: n.duration,
      release: false,
    });
    if (n.duration && n.requireRelease)
      strikes.push({
        time: n.time + n.duration,
        lane: n.lane,
        width: n.width,
        hold: 0,
        release: true,
      });
  }
  strikes.sort((a, b) => a.time - b.time);
  const rows: Row[] = [];
  const last = Array(7).fill(-Infinity) as number[];
  const occupied = Array(7).fill(-Infinity) as number[];
  let chords = 0,
    maxChord = 0,
    holds = 0,
    overlaps = 0,
    shortest = Infinity,
    repeats = 0;
  let previous = -Infinity;
  const used = new Set<number>();
  for (let i = 0; i < strikes.length;) {
    const time = strikes[i].time;
    const held = occupied.filter((end) => end > time).length;
    let heads = 0,
      weight = 0,
      left = 0,
      right = 0;
    while (i < strikes.length && strikes[i].time === time) {
      const s = strikes[i++];
      // A required release is a separate timed action, never a second tap.
      if (s.release) {
        weight += 0.55;
        continue;
      }
      heads++;
      const k = s.lane;
      used.add(k);
      if (k > 0 && k <= 3) left++;
      if (k >= 4) right++;
      weight += k && s.width > 1 ? 0.88 : 1;
      if (s.hold) {
        holds++;
        weight += 0.22;
        occupied[k] = time + s.hold;
      }
      const gap = time - last[k];
      if (gap < 300 && s.width === 1) {
        weight += 0.65 * (1 - gap / 300);
        repeats++;
      }
      last[k] = time;
    }
    if (heads) {
      shortest = Math.min(shortest, time - previous);
      previous = time;
      if (heads > 1) chords++;
      maxChord = Math.max(maxChord, heads);
      weight +=
        0.3 * (heads - 1) +
        0.14 * (Math.max(0, left - 1) + Math.max(0, right - 1));
      if (held) {
        overlaps += heads;
        weight += 0.25 * held;
      }
    }
    rows.push({ time, weight, heads });
  }
  const peak = busiest(rows, windowMs),
    sustained = busiest(rows, 8000);
  const span = Math.max(4000, rows.at(-1)!.time - rows[0].time + 500);
  const average =
    (rows.reduce((sum, row) => sum + row.weight, 0) * 1000) / span;
  const effort =
    0.38 * average + (0.34 * sustained.load) / 8 + (0.28 * peak.load) / 2;
  const coordination = 0.48 * Math.sqrt(used.size - 1);
  const level = Math.max(
    1,
    Math.min(20, Math.round(1.56 * effort + coordination)),
  );
  return {
    level,
    peak,
    holds,
    overlaps,
    chords,
    maxChord,
    repeats,
    shortest: Number.isFinite(shortest) ? shortest : null,
  };
}
export type Rating = NonNullable<ReturnType<typeof estimateLevel>>;
export const levelText = (rating: Rating | null) =>
  rating ? "Lv. " + rating.level : "Lv. —";
