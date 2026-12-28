import type { TimingPoint } from "./rules.ts";

// Piecewise integral of scrolling speed. Distances stay continuous through a
// speed change, including the body of a hold which crosses a timing point.
export function timelineMap(points: TimingPoint[]) {
  const offsets = [0];
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1];
    offsets.push(
      offsets[i - 1] + (points[i].time - p.time) * p.speedMultiplier,
    );
  }
  function index(t: number) {
    let lo = 0,
      hi = points.length;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (points[mid].time <= t) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  function distance(t: number) {
    const i = index(t),
      p = points[i];
    return offsets[i] + (t - p.time) * p.speedMultiplier;
  }
  function snap(t: number, div: number) {
    if (!div) return Math.round(t);
    const i = index(t),
      p = points[i],
      step = 60000 / p.bpm / div;
    const at = p.time + Math.round((t - p.time) / step) * step;
    const next = points[i + 1]?.time ?? Infinity;
    return Math.round(at > next || next - t < Math.abs(at - t) ? next : at);
  }
  function beats(t: number, until: number, divisions = 1) {
    const out: number[] = [];
    for (let i = index(t); i < points.length && points[i].time <= until; i++) {
      const p = points[i],
        step = 60000 / p.bpm / divisions;
      const stop = Math.min(until, points[i + 1]?.time ?? Infinity);
      for (
        let k = Math.max(0, Math.ceil((t - p.time) / step));
        p.time + k * step < stop;
        k++
      )
        out.push(p.time + k * step);
    }
    return out;
  }
  return { distance, snap, beats };
}
export type TimelineMap = ReturnType<typeof timelineMap>;
