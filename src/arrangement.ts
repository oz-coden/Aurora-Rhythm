import type { Chart, Layout, Note } from "./rules.ts";
import { validateNotes, alignCues } from "./chart.ts";

export function copyRange(chart: Chart, from: number, to: number) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to <= from ||
    to > Math.floor(chart.chartEndTime) + 1
  )
    throw Error("範囲は開始 < 終了で、曲内の整数を指定してください。");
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
