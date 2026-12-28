import type { Chart, Layout, Note } from "./rules.ts";
import { validateNotes, alignCues } from "./chart.ts";

function checkRange(chart: Chart, from: number, to: number) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to <= from ||
    to > Math.floor(chart.chartEndTime) + 1
  )
    throw Error("範囲は開始 < 終了で、曲内の整数を指定してください。");
}
export function copyRange(chart: Chart, from: number, to: number) {
  checkRange(chart, from, to);
  const notes = chart.notes.filter((n) => n.time >= from && n.time < to);
  if (!notes.length) throw Error("この範囲に始点がありません。");
  return {
    notes: notes.map((n) => ({ ...n, time: n.time - from })),
    auroraCues: chart.auroraCues
      .filter((c) => c.time >= from && c.time < to)
      .map((c) => ({ ...c, time: c.time - from })),
  };
}
export function pasteRange(chart: Chart, clip: Layout, at: number) {
  if (!Number.isInteger(at) || at < 0)
    throw Error("貼り付け先を指定してください。");
  const notes = [
    ...chart.notes,
    ...clip.notes.map((n) => ({ ...n, time: n.time + at })),
  ].sort((a, b) => a.time - b.time);
  validateNotes(notes, chart.chartEndTime);
  return {
    ...chart,
    notes,
    auroraCues: alignCues(notes, [
      ...chart.auroraCues,
      ...clip.auroraCues.map((c) => ({ ...c, time: c.time + at })),
    ]),
  };
}
export function mirrorRange(chart: Chart, from: number, to: number) {
  copyRange(chart, from, to);
  const notes = chart.notes.map((n) =>
    n.time >= from && n.time < to && n.lane
      ? {
          ...n,
          lane: 8 - n.width - n.lane,
          ...(n.type === "Slide" ? { endLane: 7 - n.endLane! } : {}),
        }
      : n,
  );
  validateNotes(notes, chart.chartEndTime);
  return { ...chart, notes };
}

// Move heads to the grid as a single edit, keeping durations and Aurora
// cues attached to their original notes even when their times change.
export function quantizeRange(
  chart: Chart,
  from: number,
  to: number,
  snap: (ms: number) => number,
) {
  checkRange(chart, from, to);
  let count = 0;
  const moves = new Map<number, number>();
  const notes = chart.notes
    .map((n) => {
      if (n.time < from || n.time >= to) return n;
      const time = snap(n.time);
      if (time === n.time) return n;
      count++;
      if (n.lane === 0) moves.set(n.time, time);
      return { ...n, time };
    })
    .sort((a, b) => a.time - b.time);
  validateNotes(notes, chart.chartEndTime);
  const auroraCues = chart.auroraCues
    .map((c) => (moves.has(c.time) ? { ...c, time: moves.get(c.time)! } : c))
    .sort((a, b) => a.time - b.time);
  return { chart: { ...chart, notes, auroraCues }, count };
}
