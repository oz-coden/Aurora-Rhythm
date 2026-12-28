import { pathStep } from "./slides.ts";
import type { Note } from "./rules.ts";

export type Drill = {
  from: number;
  to: number;
  rate: number;
  loop: boolean;
  pass: number;
  previous?: number;
};
export function segment(
  notes: Note[],
  duration: number,
  a: number,
  b: number,
  includeCrossing = true,
) {
  if (
    !Number.isFinite(a) ||
    !Number.isFinite(b) ||
    a < 0 ||
    b > duration ||
    b - a < Math.min(250, duration)
  )
    return;
  // Boundary holds are included as a whole. Do not pick up new notes from
  // the extra lead or tail added solely to finish those holds.
  const chosen = notes.filter((n) => {
    const start = n[pathStep]?.from ?? n.time,
      end = n[pathStep]?.to ?? n.time + n.duration;
    return (
      (start < b || (b === duration && start === b)) &&
      (start >= a ||
        (includeCrossing && (end > a || (!!n[pathStep] && end === a))))
    );
  });
  if (!chosen.length) return;
  let start = a,
    stop = b;
  for (const n of chosen) {
    start = Math.min(start, n.time);
    stop = Math.max(stop, n.time + n.duration);
  }
  return { start, stop, chosen };
}
