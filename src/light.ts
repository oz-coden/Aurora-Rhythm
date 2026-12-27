import type { Cue } from "./rules.ts";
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
