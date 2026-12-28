import { parseChart } from "../src/chart.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { auto, score, grade, units, covers } from "../src/rules.ts";
import { selection } from "../src/session.ts";
import { judgmentTail } from "../src/performance.ts";
import { skyColor, first } from "../src/light.ts";
const chart = JSON.parse(readFileSync("assets/Afterglow.arc")),
  legacy = JSON.parse(readFileSync("legacy/unity/test_chart.arc"));
const notes = chart.notes,
  cues = chart.auroraCues;
const hold = notes.find((n) => n.type === "Long");
const press = (at, duration = 85, key = "Space") => [
  { key, at, down: true },
  { key, at: at + duration, down: false },
];
for (const [part, n] of [
  [notes, 59],
  [notes.filter((n) => n.lane === 0), 8],
  [legacy.notes, 6],
]) {
  test("one award per part, " + n + " units", () => {
    assert.equal(units(part), n);
    const r = score(part, auto(part), 26000);
    assert.equal(r.points, 1000000);
    assert.equal(r.max, n);
    assert.deepEqual(r.counts, [n, 0, 0, 0]);
    assert.deepEqual(score(part, [], 26000).counts, [0, 0, 0, n]);
  });
}
test("legacy Aurora timing and color survive", () => {
  const a = parseChart(JSON.stringify(legacy), 6000).auroraCues;
  assert.equal(a[0].color, "#FF4444");
  assert.equal(a[1].time, 4000);
  assert.equal(skyColor(a, 5000), "#4444ff");
});
test("timed color independent from performances and seeking", () => {
  for (const c of cues) {
    assert.equal(skyColor(cues, c.time + 720), c.color);
    assert.equal(
      skyColor(cues, c.time + 800),
      skyColor(
        cues.filter((x) => x.time <= c.time + 800),
        c.time + 800,
      ),
    );
  }
  assert.equal(skyColor(cues, 0), first);
});
test("changing lighting never changes a score", () => {
  const v = structuredClone(chart);
  v.auroraCues[0].color = "#ffdf7f";
  v.auroraCues[0].strength = 0;
  assert.deepEqual(
    parseChart(JSON.stringify(v), 26000).auroraCues,
    v.auroraCues,
  );
  assert.deepEqual(
    score(notes, auto(notes), 26000),
    score(v.notes, auto(notes), 26000),
  );
});
test("reject dangling cues and invalid cue parameters", () => {
  for (const [k, value] of [
    ["time", 1],
    ["shape", "toString"],
    ["strength", 150],
    ["color", "url(about:blank)"],
  ]) {
    const v = structuredClone(chart);
    v.auroraCues[0][k] = value;
    assert.throws(() => parseChart(JSON.stringify(v), 26000).auroraCues);
  }
  const v = structuredClone(chart);
  v.notes.splice(
    v.notes.findIndex((n) => n.lane === 0),
    1,
  );
  assert.throws(() => parseChart(JSON.stringify(v), 26000).auroraCues);
});
test("endpoints, early and late", () => {
  for (const sign of [1, -1])
    for (const [d, g] of [
      [40, 0],
      [41, 1],
      [80, 1],
      [81, 2],
      [120, 2],
      [121, 3],
      [200, 3],
    ])
      assert.equal(grade(d * sign), g);
});
test("aliases together cause a single strike", () => {
  const a = notes.filter((n) => n.lane === 0);
  const r = score(
    a,
    [...press(2000, 90), ...press(2020, 100, "ShiftLeft")],
    2500,
  );
  assert.deepEqual(r.counts, [1, 0, 0, 0]);
  assert.equal(r.held.size, 0);
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6].filter((i) => covers({ ...a[0], width: 2 }, i)),
    [0, 1, 6],
  );
});
test("a missed preceding note cannot consume the next one", () => {
  const a = notes.find((n) => n.lane === 0),
    prev = { ...a, time: a.time - 250 };
  assert.deepEqual(
    score([prev, a], press(a.time - 80), 3000).counts,
    [0, 1, 0, 1],
  );
});
test("hold interruptions have bounded weight", () => {
  const n = { ...hold, time: 1000, duration: 1000, lane: 0 };
  assert.deepEqual(
    score([n], [...press(1000, 500), ...press(1550, 500)], 3000).counts,
    [1, 1, 0, 0],
  );
  assert.deepEqual(score([n], press(1000, 190), 3000).counts, [1, 0, 0, 1]);
  assert.deepEqual(
    score([{ ...n, requireRelease: true }], press(1000, 1100), 3000).counts,
    [1, 0, 1, 0],
  );
  assert.deepEqual(
    score([{ ...n, requireRelease: true }], press(1000, 1300), 3000).counts,
    [1, 0, 0, 1],
  );
});
test("stable playback under skipped render frames", () => {
  const log = auto(notes);
  const events = score(notes, log, 26000).hits;
  for (const step of [1000 / 30, 1000 / 60, 1000 / 144, 360])
    for (let t = 0; t <= 26000; t += step) {
      const r = score(
        notes,
        log.filter((e) => e.at <= t),
        t,
      );
      assert.deepEqual(
        r.hits,
        events.filter((e) => e.at <= t),
      );
    }
});

test("practice results are complete at either extreme of input offset", () => {
  for (const n of notes)
    for (const offset of [-200, 200]) {
      const { chosen: part, stop } = selection(notes, chart.chartEndTime, {
        kind: "focus",
        center: n.time,
        automatic: false,
      });
      const end = stop + judgmentTail;
      assert.ok(part.includes(n));
      assert.equal(score(part, [], end - offset).hits.length, units(part));
      assert.equal(score(part, auto(part), end - offset).points, 1000000);
    }
});
