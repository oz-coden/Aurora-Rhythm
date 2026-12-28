import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auto, score, createJudge } from "../src/rules.ts";
import { validTake, playNotes } from "../src/performance.ts";
import { PlaybackSession } from "../src/session.ts";
import { outcome, accuracy } from "../src/results.ts";
const tap = { type: "Tap", duration: 0, lane: 1, time: 1000, width: 1 };
const slide = { ...tap, type: "Slide", endLane: 3, duration: 600 };
function press(key, at) {
  return [
    { at, down: true, key },
    { at: at + 25, down: false, key },
  ];
}
test("Early slide crossings keep their raw delta and allow another attempt outside the window", () => {
  for (const [dt, expected] of [
    [-280, 2],
    [-220, 1],
    [-160, 0],
    [80, 0],
    [140, 1],
    [200, 2],
  ]) {
    const r = score(
      [slide],
      [...press("KeyS", 1000), ...press("KeyD", 1300 + dt)],
      2200,
    );
    assert.equal(r.hits[1].g, expected);
    assert.equal(r.hits[1].dt, dt);
  }
  for (const n of [slide, tap]) {
    const events = [
      ...press("KeyS", n.type === "Tap" ? 840 : 770),
      ...auto([n]),
    ];
    assert.equal(score([n], events, 2000).points, 1000000);
  }
  const judge = createJudge([slide]);
  judge.at(1800);
  for (const e of [
    ...press("KeyS", 1000),
    ...press("KeyD", 1020),
    ...press("KeyF", 1440),
  ])
    judge.add(e);
  assert.deepEqual(judge.at(2100).counts, [2, 0, 1, 0]);
});
test("Grace scales with scored units and replays retain their original judging", () => {
  const notes = Array.from({ length: 100 }, (_, i) => ({
    ...tap,
    time: 1000 + i * 300,
  }));
  const events = [
    ...auto(notes),
    ...Array.from({ length: 4 }, (_, i) =>
      press("KeyD", 1100 + 300 * i),
    ).flat(),
  ];
  const end = 32000;
  for (const legacy of [false, true]) {
    const r = score(notes, events, end, legacy ? 1 : 2);
    assert.equal(r.freeStrays, legacy ? 2 : 4);
    assert.equal(outcome(r).perfect, !legacy);
    const take = {
      events,
      at: 1,
      points: r.points,
      max: r.max,
      ...(legacy ? {} : { judging: 2 }),
    };
    assert.ok(validTake(take, notes, end));
    const session = new PlaybackSession(
      { start: 0, stop: end - 450, chosen: notes },
      { kind: "replay", take, cinema: false },
    );
    session.begin();
    session.advance(end);
    assert.equal(session.result.points, r.points);
  }
  const r = score(notes, [...events, ...press("KeyF", 1900)], end, 2);
  assert.equal(r.excess, 1);
  assert.equal(r.counts[3], 0);
  assert.equal(outcome(r).fc, false);
});
test("Full-key mashing lowers input accuracy without score deductions on all bundled multilane arrangements", () => {
  for (const title of [
    "Afterglow",
    "NightCurrent",
    "PrismDrift",
    "TimeFracture",
    "AuroraOverdrive",
  ]) {
    const c = JSON.parse(readFileSync("assets/" + title + ".arc"));
    for (const six of [false, true])
      for (const level of ["normal", "full", "veryHard"]) {
        const notes = playNotes(c, level, six);
        const keys = ["KeyS", "KeyD", "KeyF", "KeyJ", "KeyK", "KeyL"];
        if (!six) keys.push("Space");
        const events = [...new Set(notes.map((n) => n.time))].flatMap((t) =>
          keys.flatMap((k) => press(k, t)),
        );
        const r = score(notes, events, c.chartEndTime + 450);
        assert.ok(accuracy(r).input < 0.5);
        assert.equal(r.excess, 0);
        assert.equal(r.points, r.basePoints);
      }
  }
});
