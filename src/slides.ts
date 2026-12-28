import type { Note } from "./rules.ts";

// Reflect the occupied interval, including the far end of a slide.
export function mirrorNote(n: Note): Note {
  return n.lane === 0
    ? n
    : {
        ...n,
        lane: 8 - n.width - n.lane,
        ...(n.type === "Slide" ? { endLane: 7 - n.endLane! } : {}),
      };
}

// Keep authoring gestures intact on disk. Expand only after difficulty selection.
// A symbol keeps runtime links out of JSON and distinct from imported metadata.
export const pathStep = Symbol("slide");
export type Step = {
  from: number;
  to: number;
  next?: number;
  direction: number;
};
export function expandSlides(notes: Note[]): Note[] {
  if (!notes.some((n) => n.type === "Slide")) return notes;
  const result: Note[] = [];
  for (const note of notes) {
    if (note.type !== "Slide") {
      result.push(note);
      continue;
    }
    const delta = note.endLane! - note.lane,
      steps = Math.abs(delta),
      direction = Math.sign(delta);
    const time = (i: number) =>
      note.time + Math.round((note.duration * i) / steps);
    for (let i = 0; i <= steps; i++)
      result.push({
        type: "Tap",
        time: time(i),
        lane: note.lane + direction * i,
        width: 1,
        duration: 0,
        color: note.color,
        [pathStep]: {
          from: note.time,
          to: time(steps),
          next: i < steps ? time(i + 1) : undefined,
          direction,
        },
      });
  }
  return result.sort((a, b) => a.time - b.time);
}
