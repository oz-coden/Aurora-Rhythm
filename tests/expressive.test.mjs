import test from "node:test";
import assert from "node:assert/strict";
import { score, auto, createJudge } from "../src/rules.ts";
import {
  accuracy,
  outcome,
  marks,
  attempt,
  advanceProgress,
} from "../src/results.ts";
import { validTake } from "../src/performance.ts";
const tap = (time, lane = 1) => ({
  time,
  lane,
  type: "Tap",
  duration: 0,
  width: 1,
});
const press = (at, key = "KeyS") => [
  { key, at, down: true },
  { key, at: at + 20, down: false },
];
const notes = [tap(1000), tap(5000)];
test("Good sustains FC and clears even below B while accuracy awards stay distinct", () => {
  for (const [offset, points, mark] of [
    [0, 1000000, "AA · ALL AURORA"],
    [80, 750000, "FC+"],
    [120, 500000, "FC"],
  ]) {
    const events = [...press(1000 + offset), ...press(5000 + offset)];
    const r = score(notes, events, 6000);
    const a = attempt(r, "Song", "full", false, 3, 1);
    assert.equal(r.max, 2);
    assert.equal(r.points, points);
    assert.equal(outcome(r).clear, true);
    assert.deepEqual(marks(a), ["CLEAR", mark]);
    const p = advanceProgress("a", undefined, a);
    assert.equal(p.clears, 1);
    assert.equal(p.fullCombos, 1);
    assert.ok(
      validTake({ judging: 3, events, points, max: 2, at: 1 }, notes, 6000),
    );
  }
  const miss = score(notes, press(1000), 6000);
  assert.equal(miss.max, 1);
  assert.equal(outcome(miss).fc, false);
  assert.equal(outcome(miss).clear, false);
});
test("Improvisation in empty passages is free and matching is independent of press order", () => {
  const log = [
    ...press(100),
    ...press(850),
    ...press(3200),
    ...press(5200),
    ...auto(notes),
  ];
  const r = score(notes, log, 6000);
  assert.deepEqual(accuracy(r), { timing: 1, coverage: 1, input: 1 });
  assert.equal(accuracy(score(notes, [], 6000)).input, null);
  for (const events of [
    [...press(1000, "KeyJ"), ...log],
    [...log, ...press(1000, "KeyJ")],
  ]) {
    const result = score(notes, events, 6000);
    assert.equal(accuracy(result).input, 2 / 3);
    assert.equal(outcome(result).perfect, true);
    assert.equal(result.points, 1e6);
  }
  const j = createJudge(notes, log);
  j.at(6000);
  for (const e of press(1000, "KeyJ")) j.add(e);
  assert.equal(accuracy(j.at(6000)).input, 2 / 3);
});
test("Hit coverage includes hold tails, input accuracy counts a single press", () => {
  const hold = { ...tap(1000), type: "Long", duration: 1000 };
  const r = score([hold], [...press(1000), ...press(1000, "KeyJ")], 3000);
  assert.deepEqual(accuracy(r), { timing: 1, coverage: 0.5, input: 0.5 });
  assert.equal(outcome(r).fc, false);
});
test("Existing FC marks retain their Great-or-better distinction", () => {
  const a = attempt(
    score(notes, press(1000), 6000),
    "Song",
    "full",
    false,
    3,
    1,
  );
  const old = {
    ...advanceProgress("a", undefined, a),
    fc: true,
    fcPlus: undefined,
    points: 750000,
  };
  assert.deepEqual(marks(advanceProgress("a", old, a)), ["CLEAR", "FC+"]);
});

test("Coverage and timing separate missed notes from the timing of successful notes", () => {
  const chart = Array.from({ length: 59 }, (_, i) => tap(500 * i + 500));
  const events = chart
    .slice(0, 58)
    .flatMap((n, i) => press(n.time + (i < 34 ? 0 : i < 53 ? 60 : 100)));
  const r = score(chart, events, 31000);
  assert.deepEqual(r.counts, [34, 19, 5, 1]);
  assert.equal(r.points, 860169);
  assert.equal(r.max, 58);
  assert.deepEqual(accuracy(r), { timing: 0.875, coverage: 58 / 59, input: 1 });
});
