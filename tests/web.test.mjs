import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auto, createJudge, score } from "../src/rules.ts";
import { normalize, parseChart, emptyChart, editNote } from "../src/chart.ts";
import {
  ActionController,
  Action,
  Engine,
  KeyCode,
  TimeMapping,
  defineActions,
} from "@simpludify/runtime";
import { timelineMap } from "../src/timing.ts";
const fixture = readFileSync("tests/fixtures/lights.arc", "utf8");
const chart = parseChart(fixture, 6000);
const sample = parseChart(readFileSync("assets/Afterglow.arc", "utf8"), 26000);
const tap = (time, lane) => ({
  time,
  lane,
  width: 1,
  duration: 0,
  type: "Tap",
  color: "#94caff",
});
test("v2 chart preserves holds, lighting and metadata", () => {
  assert.equal(chart.metadata.artist, "Test Artist");
  assert.equal(chart.notes[2].width, 2);
  assert.equal(chart.auroraCues[1].color, "#4444ff");
  assert.equal(chart.auroraCues[0].shape, "rain");
  assert.equal(score(chart.notes, auto(chart.notes), 6000).points, 1000000);
  assert.deepEqual(parseChart(JSON.stringify(chart), 6000), chart);
});
test("parse before swapping, reject invalid formats, ranges, types, overlaps and orphan cues", () => {
  assert.throws(() => parseChart(fixture, 5000));
  assert.throws(() => parseChart("not-json", 26000));
  for (const v of [
    { formatVersion: undefined },
    { formatVersion: 1 },
    { formatVersion: 30 },
    { chartEndTime: 0 },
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
    assert.throws(() => normalize({ ...JSON.parse(fixture), ...v }, 6000));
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
test("replayed times on the same playback segment ignore callback delay", () => {
  for (const delay of [0, 120, 230]) {
    const mapping = new TimeMapping({
      sourceTime: 1.2 + delay / 1000,
      localTime: 2.8 + delay / 1000,
    });
    assert.equal(Math.round(mapping.at(1.21) * 1000), 2810);
  }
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
import { serializeChart } from "../src/chart.ts";
test("two pointers, a physical key and repeats retain only first-down and last-up timestamps", () => {
  const engine = new Engine();
  const pad = defineActions({ Space: Action.button() });
  const controls = new ActionController(pad, {
    input: engine.input,
    scene: engine.scene,
    bindings: { Space: { keys: [KeyCode.Space, KeyCode.ShiftLeft] } },
  });
  const keyboard = engine.input.createKeyboardSource();
  const a = controls.createSource(),
    b = controls.createSource();
  engine.step(0);
  keyboard.set(KeyCode.Space, true, 0.1);
  keyboard.set(KeyCode.Space, true, 0.102);
  a.set(pad.Space, true, 0.104);
  b.set(pad.Space, true, 0.105);
  keyboard.set(KeyCode.ShiftLeft, true, 0.106);
  keyboard.set(KeyCode.Space, false, 0.107);
  b.set(pad.Space, false, 0.108);
  keyboard.set(KeyCode.ShiftLeft, false, 0.109);
  a.set(pad.Space, false, 0.111);
  a.dispose();
  b.dispose();
  engine.step(0.016);
  assert.deepEqual(
    controls.events.map((e) => [e.action.name, e.down, e.time]),
    [
      ["Space", true, 0.1],
      ["Space", false, 0.111],
    ],
  );
  engine.dispose();
});
test("omitted end uses audio, saved data round-trips and unrenderable bursts fail early", () => {
  const { chartEndTime, ...partial } = chart;
  const c = normalize(partial, 6010);
  assert.equal(c.chartEndTime, 6010);
  assert.deepEqual(parseChart(serializeChart(c), 6010), c);
  assert.throws(() =>
    normalize(
      {
        formatVersion: 2,
        metadata: c.metadata,
        notes: Array.from({ length: 65 }, (_, i) => tap(i * 8, 1)),
      },
      6010,
    ),
  );
});

test("slides interpolate missing key times in both directions without crossing mirrored Space", async () => {
  const { crossedLanes } = await import("../src/play-input.ts");
  const trace = (a, b, start = 50) =>
    crossedLanes(17, a, b, start, 200).map(({ index, time }) => [index, time]);
  assert.deepEqual(trace(1, 4), [
    [2, 100],
    [3, 150],
    [4, 200],
  ]);
  assert.deepEqual(trace(6, 3), [
    [5, 100],
    [4, 150],
    [3, 200],
  ]);
  assert.deepEqual(trace(0, 6), [[6, 200]]);
  assert.deepEqual(trace(6, 0), [[0, 200]]);
  assert.deepEqual(trace(2, 2), []);
  assert.deepEqual(trace(2, 4, 200), [
    [3, 200],
    [4, 200],
  ]);
  assert.deepEqual(trace(2, 4, 201), [
    [3, 200],
    [4, 200],
  ]);
});
