import { freeAt, occupies, maxNotes } from "./chart.ts";
import { pasteRange } from "./arrangement.ts";
import type { Chart, Note } from "./rules.ts";

export type Stroke = { lane: number; time: number; release?: number };

// Record in chart milliseconds. Aliases and multiple fingers share one lane.
export class Recording {
  readonly strokes: Stroke[] = [];
  private held = new Map<string, Stroke>();
  readonly from: number;
  readonly end: number;
  constructor(from: number, end: number) {
    this.from = from;
    this.end = end;
  }

  press(id: string, lane: number, at: number) {
    if (at < this.from || at >= this.end || this.held.has(id)) return;
    let stroke = [...this.held.values()].find((s) => s.lane === lane);
    if (!stroke) {
      if (this.strokes.length >= maxNotes) return;
      stroke = { lane, time: at };
      this.strokes.push(stroke);
    }
    this.held.set(id, stroke);
  }
  release(id: string, time: number) {
    const stroke = this.held.get(id);
    if (!stroke) return;
    this.held.delete(id);
    if (![...this.held.values()].includes(stroke))
      stroke.release = Math.min(this.end, Math.max(stroke.time, time));
  }
  finish(time: number) {
    for (const id of this.held.keys()) this.release(id, time);
  }
  down(lane: number) {
    for (const stroke of this.held.values())
      if (stroke.lane === lane) return true;
    return false;
  }
}

// Existing notes always win, including holds starting before the recording.
// Rebuild from the unmodified strokes on every grid change.
export function reviewRecording(
  chart: Chart,
  take: Recording,
  snap: (ms: number) => number,
) {
  const limit = (t: number) =>
    Math.max(Math.ceil(take.from), Math.min(Math.floor(take.end), snap(t)));
  const notes: Note[] = [];
  const lanes = Array.from({ length: 7 }, (_, i) =>
    chart.notes.filter((n) => occupies(n, i)),
  );
  const cursor = lanes.map(() => 0),
    until = lanes.map(() => -1);
  for (const s of [...take.strokes].sort((a, b) => a.time - b.time)) {
    const time = limit(s.time),
      lane = s.lane;
    const release = s.release ?? s.time;
    const duration = release - s.time >= 300 ? limit(release) - time : 0;
    const long = duration >= 201;
    const n: Note = {
      time,
      lane,
      type: long ? "Long" : "Tap",
      width: 1,
      duration: long ? duration : 0,
      color: long ? "#ffcf81" : "#8af7f3",
    };
    const busy = lanes[lane];
    while (cursor[lane] < busy.length && freeAt(busy[cursor[lane]]) <= time)
      cursor[lane]++;
    const next = busy[cursor[lane]];
    if (time < until[lane] || (next && next.time < freeAt(n))) continue;
    notes.push(n);
    until[lane] = freeAt(n);
  }
  const result = pasteRange(chart, { notes, auroraCues: [] }, 0);
  return { result, notes, skipped: take.strokes.length - notes.length };
}
