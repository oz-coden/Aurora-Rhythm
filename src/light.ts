import type { Note, Cue, BackgroundPoint, Chart, Result } from "./rules.ts";
export function auroraPower(
  r: Pick<Result, "combo" | "max" | "points">,
  ended: boolean,
) {
  const combo = ended ? r.max : r.combo;
  return 0.55 * Math.min(1, combo / 40) + (0.45 * r.points) / 1000000;
}

export const colors = [
  "#50f5d1",
  "#64efff",
  "#57beff",
  "#b09cff",
  "#eca1ff",
  "#ff86c3",
  "#ffac85",
  "#ffdf7f",
];
export const forms = { arch: "光の波", rain: "光の雨", bloom: "光の花" };
export const first = "#56cfff";
export function rgb(c: string) {
  return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
}
export function mix(a: string, b: string, f: number) {
  const x = rgb(a),
    y = rgb(b),
    q = Math.min(1, Math.max(0, f));
  return (
    "#" +
    x
      .map((n, i) =>
        Math.round(n + (y[i] - n) * q)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function skyColor(cues: Cue[], time: number) {
  let lo = 0,
    hi = cues.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cues[mid].time <= time) lo = mid + 1;
    else hi = mid;
  }
  const i = lo - 1;
  if (i < 0) return first;
  const t = Math.min(1, (time - cues[i].time) / 720);
  return mix(i ? cues[i - 1].color : first, cues[i].color, t * t * (3 - 2 * t));
}

export function pointsFor(chart: Chart): BackgroundPoint[] {
  return (
    chart.background ??
    chart.auroraCues.map(({ time, color }) => ({ time, color, fade: 720 }))
  );
}

// Resolve interrupted fades once, then both playback and arbitrary seeks
// sample the same curve without depending on frame order.
export function skyTrack(chart: Chart) {
  if (!chart.background) return (ms: number) => skyColor(chart.auroraCues, ms);
  const points = chart.background;
  const from: string[] = [];
  function sample(i: number, ms: number): string {
    if (i < 0) return first;
    const p = points[i];
    if (ms >= p.time + p.fade) return p.color;
    const t = (ms - p.time) / p.fade;
    return mix(from[i], p.color, t * t * (3 - 2 * t));
  }
  for (let i = 0; i < points.length; i++)
    from.push(sample(i - 1, points[i].time));
  return (ms: number) => {
    let lo = 0,
      hi = points.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (points[mid].time <= ms) lo = mid + 1;
      else hi = mid;
    }
    return sample(lo - 1, ms);
  };
}

// A session and its visual effects use the same selected layout. Keep
// authored notes intact when applying the color of each Aurora cue.
export function performanceLights(chart: Chart, chosen: Note[]) {
  const cueByTime = new Map(chart.auroraCues.map((c) => [c.time, c]));
  const notes = chosen.map((n) =>
    n.lane ? n : { ...n, color: cueByTime.get(n.time)!.color },
  );
  return { chart, notes, tintAt: skyTrack(chart), cueByTime };
}
