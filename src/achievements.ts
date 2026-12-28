import { performanceKey, type Difficulty } from "./performance.ts";
import { distribution, outcome } from "./results.ts";
import type { Chart, Result } from "./rules.ts";

// Extra lifetime marks for the Play directory. Keep song metadata private.
const prefix = "aurora.award.";
export function unlock(mark: string) {
  try {
    localStorage.setItem(prefix + mark, "1");
  } catch {
    // Storage can be disabled independently of audio playback.
  }
}
function layoutKey(song: string, chart: Chart, level: Difficulty) {
  return performanceKey(song, chart, level === "veryHard" ? level : "full");
}
export async function authored(
  song: string,
  before: Chart,
  after: Chart,
  level: Difficulty,
) {
  if (!(level === "veryHard" ? after.veryHard : after)?.notes.length) return;
  try {
    const [old, id] = await Promise.all([
      layoutKey(song, before, level),
      layoutKey(song, after, level),
    ]);
    if (old === id) return;
    localStorage.setItem("aurora.created." + id, "1");
    unlock("create");
  } catch {
    // Optional browser storage.
  }
}
export function specialMarks(r: Result) {
  const { fast, slow } = distribution(r);
  const marks: string[] = [];
  if (r.counts[3] === 1) marks.push("near");
  if (fast >= 30) marks.push("fast");
  if (slow >= 30) marks.push("slow");
  return marks;
}
export async function completedSong(
  song: string,
  chart: Chart,
  level: Difficulty,
  r: Result,
) {
  specialMarks(r).forEach(unlock);
  const { fc, clear } = outcome(r);
  if (clear && !fc) return;
  try {
    const id = await layoutKey(song, chart, level);
    if (localStorage.getItem("aurora.created." + id) === "1")
      unlock(fc ? "own-fc" : "own-fail");
  } catch {
    // No local authorship information.
  }
}
