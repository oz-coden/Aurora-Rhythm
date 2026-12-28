import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { score, auto, createJudge } from "../src/rules.ts";
import { currentTake, validTake, playNotes } from "../src/performance.ts";
import {
  advanceProgress,
  attempt,
  certification,
  outcome,
} from "../src/results.ts";
import { timingText, transient } from "../src/feedback.ts";
const tap = (time, lane = 1) => ({
  time,
  lane,
  duration: 0,
  type: "Tap",
  width: 1,
  color: "#123456",
});
const press = (key, at, length = 55) => [
  { key, at, down: true },
  { key, at: at + length, down: false },
];
const chord = ["KeyS", "KeyD", "KeyF", "KeyJ", "KeyK", "KeyL", "Space"];
for (const name of ["Afterglow", "NightCurrent"]) {
  test(name + ": plain eighth-note chords fail every multi-lane chart", () => {
    const c = JSON.parse(readFileSync("assets/" + name + ".arc"));
    const end = c.chartEndTime + 450,
      dt = 30000 / c.metadata.baseBpm;
    for (const mode of ["normal", "full", "veryHard"])
      for (const six of [false, true]) {
        const notes = playNotes(c, mode, six),
          log = [];
        for (let i = 0; i * dt < c.chartEndTime; i++)
          for (const key of chord.slice(0, six ? 6 : 7))
            log.push(...press(key, i * dt, dt * 0.65));
        const r = score(notes, log, end);
        assert.equal(outcome(r).clear, false);
        assert.ok(r.points < 700000 && r.excess > 0);
        assert.equal(outcome(r).fc, false);
        assert.equal(score(notes, auto(notes), end).points, 1e6);
        if (!six) {
          assert.ok(r.basePoints >= 850000);
          const legacy = {
            at: 1,
            events: log,
            max: r.max,
            points: r.basePoints,
          };
          const fresh = currentTake(legacy, notes, end);
          assert.equal(fresh.points, r.points);
          assert.ok(validTake(fresh, notes, end));
          assert.equal(
            currentTake({ ...legacy, rules: 2 }, notes, end),
            undefined,
          );
          assert.equal(
            currentTake({ ...legacy, points: legacy.points - 1 }, notes, end),
            undefined,
          );
        }
      }
  });
}
test("grace is per run; extra keys have no timing sample and replay identically", () => {
  const notes = [tap(600), tap(1000, 0)];
  const log = [
    ...auto(notes),
    ...press("KeyL", 50),
    ...press("KeyJ", 530),
    ...press("KeyK", 640),
    ...press("KeyL", 1400),
  ];
  const j = createJudge(notes, log);
  assert.equal(j.at(2000).points, 1e6);
  const extra = press("KeyD", 900);
  extra.forEach((e) => j.add(e));
  const r = j.at(2000);
  assert.equal(r.strays, 3);
  assert.equal(r.points, 666667);
  assert.deepEqual(r.counts, [2, 0, 0, 0]);
  for (const k of ["fc", "perfect", "lights"])
    assert.equal(outcome(r)[k], false);
  assert.equal(j.at(700).strays, 2);
  assert.deepEqual(j.at(2000), score(notes, [...log, ...extra], 2000));
});
test("real chords, overlapping aliases, key repeats and swapping a wide hold are legal", () => {
  const notes = [
    tap(600, 0),
    { ...tap(600), type: "Long", duration: 800, width: 2 },
    tap(600, 4),
  ];
  const r = score(
    notes,
    [
      ...press("KeyJ", 600),
      ...press("KeyS", 600, 460),
      ...press("KeyD", 900, 520),
      ...press("Space", 600),
      ...press("ShiftLeft", 610),
      { key: "KeyS", down: true, at: 640 },
    ],
    2000,
  );
  assert.equal(r.strays, 0);
  assert.equal(r.points, 1e6);
});
test("certificates require multiple eligible charts in a single mode, independent of title", () => {
  const ns = Array.from({ length: 30 }, (_, i) => tap(500 + i * 250));
  const run = (n, extra = []) =>
    attempt(
      score(n, [...auto(n), ...extra], 9500),
      "Custom",
      "full",
      false,
      14,
      420,
    );
  const a = advanceProgress("x", undefined, run(ns));
  const b = advanceProgress("y", undefined, { ...run(ns), six: true });
  const c = advanceProgress("z", undefined, run(ns.slice(1)));
  const d = advanceProgress(
    "w",
    undefined,
    run(ns, [
      ...press("KeyD", 500),
      ...press("KeyD", 800),
      ...press("KeyD", 1000),
    ]),
  );
  assert.equal(certification([a, b, c, d], false).title, "二段");
  const e = advanceProgress("w", d, run(ns));
  assert.equal(certification([a, b, c, e], false).title, "皆伝");
  assert.equal(certification([a, b, c, e], true).title, "二段");
  assert.equal(certification([c, d], false).title, "未認定");
});
test("feedback has a neutral band and bounded distinct PCM bursts", () => {
  assert.equal(timingText(-5), "-5 ms");
  assert.equal(timingText(5), "+5 ms");
  assert.match(timingText(-6), /^FAST/);
  assert.match(timingText(6), /^SLOW/);
  const clips = [0, 1, 2, 3, 4].map((k) => transient(k).channels[0]);
  assert.equal(new Set(clips.map((c) => c[50])).size, 5);
  for (const c of clips)
    assert.ok(c.every((v) => Math.abs(v) < 1) && c.length < 4800);
});
