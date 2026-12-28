import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estimateLevel } from "../src/rating.ts";
import {
  parseChart,
  serializeChart,
  normalize,
  editNote,
} from "../src/chart.ts";
import {
  layoutOf,
  playNotes,
  updateLayout,
  performanceKey,
  validTake,
} from "../src/performance.ts";
import { auto, score, units } from "../src/rules.ts";

const levels = ["solo", "normal", "full", "veryHard"];
const tap = (time, lane = 1) => ({
  time,
  lane,
  type: "Tap",
  duration: 0,
  width: 1,
  color: "#71acff",
});
for (const [name, count, combo, ratings, peak, heads] of [
  ["Afterglow", 114, 119, [1, 4, 6, 11], 20250, 13],
  ["NightCurrent", 180, 189, [1, 5, 8, 15], 24792, 20],
]) {
  test(
    name +
      " has an independently playable VERY HARD chart and rising load across the four charts",
    async () => {
      const raw = JSON.parse(readFileSync("assets/" + name + ".arc", "utf8"));
      const c = parseChart(JSON.stringify(raw), raw.chartEndTime);
      const ns = playNotes(c, "veryHard");
      assert.equal(ns.length, count);
      assert.equal(units(ns), combo);
      const events = auto(ns),
        end = c.chartEndTime + 450;
      const result = score(ns, events, end);
      assert.equal(result.points, 1e6);
      assert.equal(result.max, combo);
      assert.ok(
        validTake(
          { judging: 3, at: 0, points: result.points, max: combo, events },
          ns,
          end,
        ),
      );
      assert.deepEqual(
        levels.map((level) => estimateLevel(playNotes(c, level)).level),
        ratings,
      );
      assert.equal(estimateLevel(ns).peak.start, peak);
      assert.equal(estimateLevel(ns).peak.heads, heads);
      const { veryHard, ...old } = c;
      assert.ok(veryHard);
      for (const level of levels.slice(0, 3))
        assert.equal(
          await performanceKey(name, c, level),
          await performanceKey(name, old, level),
        );
    },
  );
}
test("rating follows the chart, survives cosmetic edits and offsets, and handles empty charts", () => {
  assert.equal(estimateLevel([]), null);
  assert.equal(estimateLevel([tap(30)]).shortest, null);
  const pattern = Array.from({ length: 40 }, (_, i) =>
    tap(500 * i, (i % 6) + 1),
  );
  const r = estimateLevel(pattern);
  assert.deepEqual(
    estimateLevel(
      pattern
        .toReversed()
        .map((n) => ({ ...n, color: "#0099ef", type: "Tap" })),
    ),
    r,
  );
  assert.equal(
    estimateLevel(pattern.map((n) => ({ ...n, time: n.time + 30000 }))).level,
    r.level,
  );
  assert.ok(
    estimateLevel(pattern.map((n) => ({ ...n, time: n.time / 4 }))).level >
      r.level,
  );
  assert.equal(
    estimateLevel(Array.from({ length: 120 }, (_, i) => tap(18 * i))).level,
    20,
  );
});
test("the busiest half-open two seconds prioritize physical input and keep the first match", () => {
  const a = estimateLevel([
    tap(0),
    tap(2000),
    tap(12000),
    tap(12100, 3),
    tap(12200),
    tap(14000),
  ]);
  assert.equal(a.peak.start, 12000);
  assert.equal(a.peak.heads, 3);
  assert.equal(a.repeats, 1);
  assert.equal(a.shortest, 100);
  assert.equal(estimateLevel([tap(50), tap(2050)]).peak.start, 50);
  const chord = estimateLevel([tap(0), tap(0, 3)]);
  assert.equal(chord.chords, 1);
  assert.equal(chord.maxChord, 2);
  assert.ok(chord.peak.load > estimateLevel([tap(0), tap(300, 3)]).peak.load);
  assert.ok(
    estimateLevel([tap(0), tap(100)]).peak.load >
      estimateLevel([tap(0), tap(100, 2)]).peak.load,
  );
});
test("timed releases add load without inflating onset counts", () => {
  const hold = { ...tap(0), duration: 1200, type: "Long" };
  const rest = [tap(400, 3), tap(1200, 2)];
  const r = estimateLevel([{ ...hold, requireRelease: true }, ...rest]);
  assert.equal(r.peak.heads, 3);
  assert.equal(r.holds, 1);
  assert.equal(r.overlaps, 1);
  assert.equal(r.chords, 0);
  assert.equal(r.maxChord, 1);
  assert.ok(r.peak.load > estimateLevel([hold, ...rest]).peak.load);
});
test("the optional second layout validates, round trips and keeps scores and cues independent", async () => {
  const base = normalize(
    {
      formatVersion: 2,
      metadata: { title: "Test", baseBpm: 120 },
      notes: [tap(100, 0), tap(700)],
    },
    5000,
  );
  assert.throws(() => playNotes(base, "veryHard"), /VERY HARD/);
  assert.throws(
    () => normalize({ ...base, veryHard: { notes: [tap(40), tap(40)] } }, 5000),
    /重な/,
  );
  assert.throws(
    () =>
      normalize(
        {
          ...base,
          veryHard: { notes: [tap(200, 0)], auroraCues: base.auroraCues },
        },
        5000,
      ),
    /一致/,
  );
  const copy = updateLayout(
    base,
    "veryHard",
    structuredClone(layoutOf(base, "full")),
  );
  const key = (c, l) => performanceKey("same-song", c, l);
  assert.notEqual(await key(copy, "full"), await key(copy, "veryHard"));
  const view = { ...copy, ...layoutOf(copy, "veryHard") };
  const next = updateLayout(
    copy,
    "veryHard",
    editNote(view, view.notes[0], tap(250, 0)),
  );
  const loaded = parseChart(serializeChart(next), 5000);
  assert.deepEqual(loaded, next);
  assert.equal(loaded.auroraCues[0].time, 100);
  assert.equal(loaded.veryHard.auroraCues[0].time, 250);
  assert.equal(await key(base, "full"), await key(loaded, "full"));
  assert.notEqual(await key(copy, "veryHard"), await key(loaded, "veryHard"));
  assert.deepEqual(
    updateLayout(loaded, "full", editNote(loaded, loaded.notes[1])).veryHard,
    next.veryHard,
  );
});
