import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auto, createJudge, score } from "../src/rules.ts";
import { normalize, parseChart, emptyChart, editNote } from "../src/chart.ts";
import { songTime } from "../src/audio-clock.ts";
import { timelineMap } from "../src/timing.ts";
const unity = readFileSync("legacy/unity/test_chart.arc", "utf8");
const chart = parseChart(unity, 6000);
const sample = parseChart(readFileSync("assets/Afterglow.arc", "utf8"), 26000);
const tap = (time, lane) => ({
  time,
  lane,
  width: 1,
  duration: 0,
  type: "Tap",
  color: "#94caff",
});
test("Unity fixture migrates with timing, holds, metadata and no stale hash", () => {
  assert.equal(chart.metadata.artist, "Aurora Team");
  assert.equal(chart.notes[2].width, 2);
  assert.equal(chart.auroraCues[1].color, "#4444FF");
  assert.equal(chart.hash, undefined);
  assert.equal(chart.difficulty, 5.5);
  assert.equal(score(chart.notes, auto(chart.notes), 6000).points, 1000000);
  assert.deepEqual(parseChart(JSON.stringify(chart), 6000), chart);
});
test("parse before swapping, reject invalid formats, ranges, types, overlaps and orphan cues", () => {
  assert.throws(() => parseChart(unity, 5000));
  assert.throws(() => parseChart("not-json", 26000));
  for (const v of [
    { formatVersion: 30 },
    { timingPoints: [{ time: 0, bpm: 0 }] },
    { notes: [{ ...tap(0, 6), width: 2 }] },
    { notes: [tap(0, 1), tap(0, 1)] },
    { notes: [{ ...tap(0, 1), type: "Slide" }] },
    { notes: [{ ...tap(0, 0), color: "url(example.org)" }] },
    {
      notes: [
        { ...tap(0, 2), type: "Long", duration: 500, width: 2 },
        tap(499, 3),
      ],
    },
    { notes: [tap(0, 0)], auroraCues: [] },
    { notes: [tap(-1, 1)] },
    { notes: [tap(6001, 1)] },
  ])
    assert.throws(() => normalize({ ...JSON.parse(unity), ...v }, 6000));
});
test("edit and move an Aurora, keep its lighting and unknown fields, then remove", () => {
  const initial = emptyChart("sample.wav", 120, 6000);
  const added = editNote(initial, undefined, { ...tap(1400, 0), custom: 37 });
  added.auroraCues[0].shape = "bloom";
  const moved = editNote(added, added.notes[0], {
    ...added.notes[0],
    time: 300,
  });
  assert.equal(moved.auroraCues[0].time, 300);
  assert.equal(moved.auroraCues[0].shape, "bloom");
  assert.equal(parseChart(JSON.stringify(moved), 6000).notes[0].custom, 37);
  assert.deepEqual(editNote(moved, moved.notes[0]), initial);
  assert.equal(added.auroraCues[0].time, 1400);
});
test("segment scroll is continuous, seeking and grid snapping honor the current BPM", () => {
  const map = timelineMap([
    { time: 0, bpm: 120, speedMultiplier: 1 },
    { time: 1250, bpm: 60, speedMultiplier: 2 },
  ]);
  assert.equal(map.distance(1500) - map.distance(1000), 750);
  assert.equal(map.distance(-100), -100);
  assert.deepEqual(map.beats(900, 2500), [1000, 1250, 2250]);
  assert.equal(map.snap(1240, 1), 1250);
  assert.equal(map.snap(1740, 2), 1750);
});
test("event time is independent of callback delay, with stale output fallback", () => {
  const anchor = { offsetMs: 1800, startSeconds: 3 };
  for (const delay of [0, 120, 230]) {
    assert.equal(
      songTime(
        anchor,
        1210,
        { contextTime: 4.1, performanceTime: 1210 + delay },
        { contextTime: 4, performanceTime: 1200 },
      ),
      2810,
    );
  }
  assert.equal(
    songTime(
      anchor,
      1210,
      { contextTime: 4.5, performanceTime: 1700 },
      { contextTime: 1, performanceTime: 1050 },
    ),
    2810,
  );
});
test("late and unordered events, a rewind and altered frame cadence match offline scoring", () => {
  const log = auto(sample.notes),
    r = createJudge(sample.notes);
  for (let i = 0; i < log.length; i += 2) {
    const a = log[i],
      b = log[i + 1];
    r.at(b.at + 250);
    r.add(b);
    r.add(a);
    const t = b.at + 350;
    assert.deepEqual(r.at(t), score(sample.notes, log.slice(0, i + 2), t));
  }
  assert.deepEqual(r.at(5000), score(sample.notes, log, 5000));
  assert.equal(r.at(26000).points, 1000000);
});
test("ten minute stream and repeated same-lane taps shorter than 88ms", () => {
  const notes = Array.from({ length: 10000 }, (_, i) => tap(i * 60, 1));
  const judge = createJudge(notes, auto(notes));
  for (let now = 0; now < 600000; now += 16) judge.at(now);
  const result = judge.at(600500);
  assert.equal(result.max, notes.length);
  assert.equal(result.points, 1000000);
});
import { InputEdges } from "../src/input-edges.ts";
import { serializeChart } from "../src/chart.ts";
test("two pointers, a physical key and repeats retain only first-down and last-up timestamps", () => {
  const edges = new InputEdges();
  assert.deepEqual(edges.change("Space", "keyboard", true, 100), {
    key: "Space",
    down: true,
    stamp: 100,
  });
  assert.equal(edges.change("Space", "keyboard", true, 102), undefined);
  assert.equal(edges.change("Space", "p1", true, 104), undefined);
  assert.equal(edges.change("Space", "p2", true, 105), undefined);
  assert.equal(edges.change("Space", "keyboard", false, 107), undefined);
  assert.equal(edges.change("Space", "p2", false, 108), undefined);
  assert.deepEqual(edges.change("Space", "p1", false, 111), {
    key: "Space",
    down: false,
    stamp: 111,
  });
  edges.change("Space", "p1", true, 137);
  edges.clear();
  assert.equal(edges.change("Space", "p1", false, 138), undefined);
});
test("missing legacy end uses audio, saved data round-trips and unrenderable bursts fail early", () => {
  const c = normalize({ ...JSON.parse(unity), chartEndTime: 0 }, 6010);
  assert.equal(c.chartEndTime, 6010);
  assert.deepEqual(parseChart(serializeChart(c), 6010), c);
  assert.throws(() =>
    normalize(
      {
        metadata: c.metadata,
        notes: Array.from({ length: 65 }, (_, i) => tap(i * 8, 1)),
      },
      6010,
    ),
  );
});
