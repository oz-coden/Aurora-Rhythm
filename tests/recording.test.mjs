import assert from "node:assert/strict";
import test from "node:test";
import { Recording, reviewRecording } from "../src/recording.ts";
import { emptyChart, normalize } from "../src/chart.ts";
import { timelineMap } from "../src/timing.ts";
import { libraryRows } from "../src/library.ts";

const chart = emptyChart("input.wav", 120, 6000);
test("aliases, repeated keys, chords, cutoff and held notes share the song clock", () => {
  const take = new Recording(1000, 6000);
  take.press("early", 3, 999);
  take.press("a", 0, 1000);
  take.press("a", 0, 1120);
  take.press("b", 0, 1130);
  take.press("s", 1, 1000);
  take.release("a", 1180);
  assert.ok(take.down(0));
  take.release("s", 1299);
  take.release("b", 1300);
  take.press("j", 4, 5500);
  take.press("late", 5, 6000);
  take.finish(6200);
  const { notes, result } = reviewRecording(chart, take, Math.round);
  assert.deepEqual(
    notes.map((n) => [n.lane, n.time, n.type, n.duration]),
    [
      [0, 1000, "Long", 300],
      [1, 1000, "Tap", 0],
      [4, 5500, "Long", 500],
    ],
  );
  assert.equal(result.auroraCues[0].time, 1000);
  assert.equal(chart.notes.length, 0);
  assert.ok(!take.down(4));
});
test("grid preview can be reverted without moving existing notes, including through tempo changes", () => {
  const take = new Recording(0, 6000);
  const map = timelineMap([
    { time: 0, bpm: 120, speedMultiplier: 1 },
    { time: 1000, bpm: 60, speedMultiplier: 1 },
  ]);
  for (const t of [492, 518, 1180]) {
    take.press("s", 1, t);
    take.release("s", t + 15);
  }
  const snapped = reviewRecording(chart, take, (t) => map.snap(t, 4));
  assert.equal(snapped.skipped, 1);
  assert.deepEqual(
    snapped.notes.map((n) => n.time),
    [500, 1250],
  );
  assert.deepEqual(
    reviewRecording(chart, take, Math.round).notes.map((n) => n.time),
    [492, 518, 1180],
  );
});
test("existing wide holds, slide paths and future taps take precedence over a take", () => {
  const base = normalize(
    {
      ...chart,
      notes: [
        { time: 300, lane: 1, type: "Long", duration: 700, width: 2 },
        { time: 300, lane: 3, type: "Slide", duration: 700, endLane: 5 },
        { time: 1500, lane: 6, type: "Tap" },
      ],
    },
    6000,
  );
  const take = new Recording(500, 6000);
  for (const [lane, at, d] of [
    [2, 500, 0],
    [4, 500, 0],
    [2, 1000, 0],
    [5, 1000, 0],
    [6, 1200, 500],
    [3, 1800, 0],
  ]) {
    take.press("a", lane, at);
    take.release("a", at + d);
  }
  const r = reviewRecording(base, take, Math.round);
  assert.equal(r.skipped, 4);
  assert.deepEqual(
    r.notes.map((n) => n.time),
    [1000, 1800],
  );
  assert.equal(r.result.notes.length, 5);
  assert.equal(base.notes.length, 3);
});
test("library queries combine name, filename and favorites without reordering source metadata", () => {
  const items = [
    { id: "b", title: "曲 12 · Creator", filename: "Jazz.wav", updated: 20 },
    { id: "a", title: "曲 2", filename: "Rock.wav", updated: 10 },
  ];
  assert.deepEqual(libraryRows(items, "ＪＡＺＺ creator", "recent"), [
    items[0],
  ]);
  assert.deepEqual(libraryRows(items, "曲", "oldest", new Set(["a"])), [
    items[1],
  ]);
  assert.equal(libraryRows(items, "", "title")[0].id, "a");
  assert.equal(items[0].id, "b");
});
