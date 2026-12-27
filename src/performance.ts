import { keys, score, type Chart, type Input, type Note } from "./rules.ts";

export type Difficulty = "solo" | "normal" | "full";
export const levels: Record<Difficulty, string> = {
  solo: "EASY",
  normal: "NORMAL",
  full: "HARD",
};

// Keep every Aurora strike. Normal selects one non-overlapping gesture at a
// time, with room to release a hold before the next Space.
export function arrange(notes: Note[], level: Difficulty) {
  if (level === "full") return notes;
  const gates = notes.filter((n) => n.lane === 0);
  if (level === "solo") return gates;
  let i = 0,
    free = -Infinity;
  return notes.filter((n) => {
    const until = n.time + n.duration + 340;
    if (!n.lane) {
      i++;
      free = until;
      return true;
    }
    if (n.time < free || until > (gates[i]?.time ?? Infinity)) return false;
    free = until;
    return true;
  });
}

export async function digest(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
export function performanceKey(song: string, c: Chart, level: Difficulty) {
  // A skin, title or sky edit can be auditioned with an existing performance.
  const id = JSON.stringify([
    1,
    song,
    level,
    c.chartEndTime,
    c.timingPoints.map((p) => [p.time, p.bpm, p.speedMultiplier]),
    arrange(c.notes, level).map((n) => [
      n.time,
      n.lane,
      n.width,
      n.duration,
      !!n.requireRelease,
    ]),
  ]);
  return digest(new TextEncoder().encode(id).buffer);
}
export type Take = { at: number; points: number; max: number; events: Input[] };
export type Records = { latest: Take; best: Take };
export function collect(previous: Records | undefined, take: Take): Records {
  return {
    latest: take,
    best:
      !previous ||
      take.points > previous.best.points ||
      (take.points === previous.best.points && take.max > previous.best.max)
        ? take
        : previous.best,
  };
}
export const judgmentTail = 450;
export const inputLimit = 100000;
export function validTake(t: Take, notes: Note[], end: number) {
  if (
    !t ||
    !Number.isFinite(t.at) ||
    !Array.isArray(t.events) ||
    t.events.length > inputLimit ||
    !t.events.every(
      (e) =>
        e &&
        typeof e.key === "string" &&
        Object.hasOwn(keys, e.key) &&
        typeof e.down === "boolean" &&
        Number.isFinite(e.at) &&
        e.at >= -200 &&
        e.at < end,
    )
  )
    return false;
  const r = score(notes, t.events, end);
  return r.points === t.points && r.max === t.max;
}

const median = (a: number[]) => {
  const b = a.slice().sort((a, b) => a - b);
  return (b[(b.length - 1) >> 1] + b[b.length >> 1]) / 2;
};
export function estimate(samples: number[]) {
  const taps = samples.filter((n) => Number.isFinite(n) && Math.abs(n) <= 225);
  if (taps.length < 5) return;
  const middle = median(taps);
  const mad = median(taps.map((n) => Math.abs(n - middle)));
  const good = taps.filter(
    (n) => Math.abs(n - middle) <= Math.max(25, mad * 3),
  );
  if (good.length < 5 || mad > 45) return;
  const offset = Math.round(median(good));
  if (Math.abs(offset) > 200) return;
  return { offset, spread: Math.round(mad), count: good.length };
}
