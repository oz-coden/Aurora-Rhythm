import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  defaultAppearance,
  headColor,
  validAppearance,
} from "../src/appearance.ts";
import { auroraPower } from "../src/light.ts";
import { playNotes, performanceKey } from "../src/performance.ts";
import { auto, score } from "../src/rules.ts";
import { mirrorNote, pathStep } from "../src/slides.ts";
import { advanceProgress, attempt, patterns } from "../src/results.ts";
const chart = JSON.parse(readFileSync("assets/Afterglow.arc", "utf8"));
const tap = (time, lane, width = 1) => ({
  time,
  lane,
  width,
  type: "Tap",
  duration: 0,
  color: "#687aff",
});
const notes = [
  tap(200, 0),
  tap(700, 1, 2),
  { ...tap(1200, 2), type: "Slide", endLane: 5, duration: 600 },
  { ...tap(2200, 3), type: "Long", duration: 800 },
  tap(3400, 1),
  tap(3400, 2),
  tap(3900, 6),
];

test("mirror preserves authored gestures, wide targets, Space and slide timing", async () => {
  const source = { ...chart, notes };
  const before = structuredClone(source);
  const ns = playNotes(source, "full", false, true);
  assert.deepEqual(
    ns.map((n) => n.lane),
    [0, 5, 5, 4, 3, 2, 4, 6, 5, 1],
  );
  assert.equal(ns[2][pathStep].direction, -1);
  assert.equal(ns[2][pathStep].next, 1400);
  assert.equal(score(ns, auto(ns), 5000).points, 1000000);
  assert.deepEqual(playNotes(source, "full", true, true), ns.slice(1));
  assert.deepEqual(notes.map(mirrorNote).map(mirrorNote), notes);
  assert.deepEqual(source, before);
  assert.equal(
    await performanceKey("a", source, "solo"),
    await performanceKey("a", source, "solo", false, true),
  );
  const symmetric = { ...chart, notes: [tap(500, 0)] };
  assert.notEqual(
    await performanceKey("a", symmetric, "full"),
    await performanceKey("a", symmetric, "full", false, true),
  );
});

test("pattern counts cover each head and hold once and lead to an actual loss", () => {
  const r = score(notes, [], 5000),
    rows = patterns(r);
  assert.equal(
    rows.reduce((a, b) => a + b.total, 0),
    r.total,
  );
  assert.deepEqual(
    rows.map((g) => [g.name, g.total]),
    [
      ["スライド", 4],
      ["長押し", 2],
      ["同時押し", 2],
      ["Aurora", 1],
      ["幅広", 1],
      ["単押し", 1],
    ],
  );
  assert.equal(rows[0].practiceAt, 1200);
  assert.ok(
    patterns(score(notes, auto(notes), 5000)).every(
      (row) => row.practiceAt === undefined,
    ),
  );
});

test("trend preserves individual scores and caps history without losing a record", () => {
  const result = score(notes, auto(notes), 5000);
  let row;
  for (let i = 0; i < 23; i++)
    row = advanceProgress("id", row, {
      ...attempt(result, "Track", "full", false, 5, i, true),
      points: 1000000 - i,
    });
  assert.equal(row.mirror, true);
  assert.equal(row.scores.length, 20);
  assert.equal(row.scores[0], 999997);
  assert.equal(row.scores.at(-1), 999978);
  assert.equal(row.points, 1000000);
  assert.equal(row.plays, 23);
});

test("palette is local, respects cues and rejects invalid settings", () => {
  const both = { ...defaultAppearance, palette: "hands" };
  assert.ok(validAppearance(both));
  assert.equal(headColor(notes[0], both), notes[0].color);
  assert.equal(headColor(notes[1], both), both.left);
  assert.equal(headColor(notes.at(-1), both), both.right);
  assert.equal(
    headColor(notes.at(-1), { ...both, palette: "single" }),
    both.left,
  );
  for (const patch of [
    { shape: "sphere" },
    { palette: "" },
    { timing: "??? " },
    { size: 10000 },
    { left: "green" },
    { right: "#eeeeeee" },
    { reactive: "false" },
  ])
    assert.equal(validAppearance({ ...both, ...patch }), false);
});

test("aurora follows combo and accumulated score, finishing on the maximum combo", () => {
  const r = { combo: 0, max: 40, points: 500000 };
  assert.ok(auroraPower(r, false) > 0);
  assert.ok(auroraPower(r, false) < auroraPower({ ...r, combo: 20 }, false));
  assert.equal(auroraPower(r, true), auroraPower({ ...r, combo: 40 }, false));
  assert.equal(auroraPower({ ...r, combo: 400, points: 1000000 }, false), 1);
});
