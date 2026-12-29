import { mirrorNote } from "./slides.ts";
import type { Chart, Layout, Note } from "./rules.ts";
import { validateNotes, alignCues, freeAt, occupies } from "./chart.ts";

// Preserve the start of the selected note. Try the adjacent lane on either
// side before shortening a new 500 ms tail to fit the available space.
export function convertNote(chart: Chart, old: Note, type: Note["type"]): Note {
  if (old.type === type) return old;
  const slide = type === "Slide";
  if (slide && !old.lane) throw Error("スライドには中央の6鍵を使います。");
  const next: Note = {
    ...old,
    type,
    width: slide ? 1 : old.width,
    endLane: undefined,
    duration: 0,
    requireRelease: false,
    color: type === "Long" ? "#ffcf81" : "#8af7f3",
  };
  if (type === "Tap") return next;

  const targets = slide
    ? [old.lane + 1, old.lane - 1].filter((lane) => lane >= 1 && lane <= 6)
    : [undefined];
  let best = 0;
  for (const lane of targets) {
    let end = Math.min(
      Math.floor(chart.chartEndTime),
      old.time + (old.duration || 500),
    );
    const candidate = { ...next, endLane: lane };
    for (const other of chart.notes) {
      if (other.time > end) break;
      if (other === old || freeAt(other) <= old.time) continue;
      if (sharesLane(candidate, other)) {
        end = Math.min(end, other.time - Number(slide));
        break;
      }
    }
    if (end - old.time > best) {
      best = end - old.time;
      next.endLane = lane;
    }
  }
  if (best < Math.max(201, old.duration))
    throw Error(
      "この位置では長さを確保できません。周囲のノーツを確認してください。",
    );
  next.duration = best;
  return next;
}
export function sharesLane(a: Note, b: Note) {
  for (let i = 0; i < 7; i++) if (occupies(a, i) && occupies(b, i)) return true;
  return false;
}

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
    n.time >= from && n.time < to ? mirrorNote(n) : n,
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
