import { performanceKey, type Difficulty } from "./performance.ts";
import {
  awardGroups,
  awardPrefix,
  readAward,
  type AwardIndex,
} from "./award-catalog.ts";
import { distribution, outcome, type Progress } from "./results.ts";
import type { Chart, Result } from "./rules.ts";

declare const AWARD_INDEX: AwardIndex;
export const createdPrefix = "aurora.created.";
export function gameAwards(rows: Progress[]) {
  return awardGroups(AWARD_INDEX, rows, readAward);
}
export function earnedAwards(rows: Progress[]) {
  return gameAwards(rows).flatMap(([, list]) => list.filter((a) => a.earned));
}

export function unlock(mark: string) {
  try {
    if (readAward(mark)) return false;
    localStorage.setItem(awardPrefix + mark, "1");
    return true;
  } catch {
    return false;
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
    localStorage.setItem(createdPrefix + id, "1");
    return unlock("create");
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
    if (localStorage.getItem(createdPrefix + id) === "1")
      unlock(fc ? "own-fc" : "own-fail");
  } catch {
    // No local authorship information.
  }
}
