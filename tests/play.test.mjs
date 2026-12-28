import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  arrange,
  estimate,
  performanceKey,
  collect,
  validTake,
} from "../src/performance.ts";
import {
  parseChart,
  normalize,
  serializeChart,
  editNote,
} from "../src/chart.ts";
import { units, auto, createJudge, score } from "../src/rules.ts";
import { skyColor, skyTrack, pointsFor } from "../src/light.ts";
import { scheduled } from "../src/sky.ts";
import { loadSettings, saveSettings } from "../src/storage.ts";

const after = parseChart(readFileSync("assets/Afterglow.arc", "utf8"), 26000);
const night = parseChart(
  readFileSync("assets/NightCurrent.arc", "utf8"),
  29000,
);
for (const [chart, counts] of [
  [after, [8, 37, 56]],
  [night, [11, 52, 83]],
]) {
  test(
    chart.metadata.title + " has three playable arrangements of its base chart",
    () => {
      for (const [i, level] of ["solo", "normal", "full"].entries()) {
        const notes = arrange(chart.notes, level);
        assert.equal(notes.length, counts[i]);
        assert.deepEqual(
          notes.filter((n) => !n.lane),
          arrange(chart.notes, "solo"),
        );
        if (level === "normal")
          assert.ok(
            notes.every(
              (n, j) =>
                !j || notes[j - 1].time + notes[j - 1].duration <= n.time,
            ),
          );
        const result = score(notes, auto(notes), chart.chartEndTime + 450);
        assert.equal(result.points, 1e6);
        assert.equal(result.max, units(notes));
      }
    },
  );
}
test("calibration rejects unstable sessions and trims tap outliers without adding existing compensation", () => {
  assert.deepEqual(estimate([37, 40, 41, 44, 39, 42, 150, -111]), {
    offset: 41,
    spread: 3,
    count: 6,
  });
  assert.equal(estimate([-55, -55, -54, -55, -57, Infinity, 300]).offset, -55);
  for (const v of [
    [],
    [1, 2, 3, 4],
    [-100, -50, 0, 70, 160],
    Array(10).fill(218),
  ])
    assert.equal(estimate(v), undefined);
});
test("personal best and most recent are independent and use max combo to break ties", () => {
  const best = { points: 1e6, max: 59 },
    other = { points: 0, max: 0 };
  const result = collect(collect(undefined, best), other);
  assert.equal(result.latest, other);
  assert.equal(result.best, best);
  assert.equal(collect(result, { ...best }).best, best);
  assert.equal(collect(result, { ...best, max: 60 }).best.max, 60);
});
test("replay key tracks audio, level, timing and playable layout but survives a new visual design", async () => {
  const id = await performanceKey("a", after, "full");
  assert.equal(
    id,
    await performanceKey(
      "a",
      {
        ...after,
        background: [],
        auroraCues: [],
        metadata: { ...after.metadata, title: "edit" },
      },
      "full",
    ),
  );
  assert.notEqual(id, await performanceKey("b", after, "full"));
  assert.notEqual(id, await performanceKey("a", after, "normal"));
  assert.notEqual(
    id,
    await performanceKey(
      "a",
      { ...after, notes: after.notes.slice(1) },
      "full",
    ),
  );
  assert.notEqual(
    id,
    await performanceKey("a", { ...after, timingPoints: [] }, "full"),
  );
});
test("saved input reproduces timing, misses and holds after JSON round trip, late input and seeks", () => {
  const notes = night.notes,
    end = night.chartEndTime + 450;
  const events = auto(notes)
    .filter((_, i) => i % 23 >= 2)
    .map((e, i) => ({ ...e, at: e.at + (i % 3) * 46 }));
  const live = createJudge(notes);
  for (const e of events) {
    live.at(e.at + 250);
    live.add(e);
  }
  const result = live.at(end);
  const t = JSON.parse(
    JSON.stringify({
      judging: result.judging,
      at: 1,
      points: result.points,
      max: result.max,
      events,
    }),
  );
  assert.equal(validTake(t, notes, end), true);
  for (const events of [
    undefined,
    [null],
    [{ key: "toString", down: true, at: 0 }],
    [{ key: "Space", at: NaN, down: true }],
    [{ key: "Space", at: end, down: true }],
  ]) {
    assert.equal(validTake({ ...t, events }, notes, end), false);
  }
  assert.equal(validTake({ ...t, points: t.points - 1 }, notes, end), false);
  for (const fps of [30, 60, 144]) {
    const play = createJudge(notes, t.events);
    for (let time = -1600; time < end; time += 1000 / fps) play.at(time);
    play.at(8300);
    const r = play.at(end);
    assert.deepEqual(r.hits, result.hits);
    assert.deepEqual(r.counts, result.counts);
    assert.equal(r.max, t.max);
    assert.equal(r.points, t.points);
  }
});
test("time-driven cues, overlapping fades, cuts and seeks are independent of Space hits", () => {
  const chart = normalize(
    {
      ...after,
      notes: [],
      auroraCues: [],
      background: [
        {
          time: 1000,
          fade: 1000,
          color: "#ffffff",
          shape: "rain",
          strength: 50,
        },
        { time: 0, fade: 0, color: "#000000" },
        { time: 1500, fade: 500, color: "#000000" },
      ],
    },
    26000,
  );
  const sky = skyTrack(chart);
  assert.equal(sky(2000), "#000000");
  assert.equal(sky(1500), "#808080");
  assert.equal(sky(1750), "#404040");
  assert.equal(sky(0), "#000000");
  assert.equal(scheduled(chart.background, 999).length, 0);
  assert.equal(scheduled(chart.background, 1300)[0].age, 300);
  assert.equal(scheduled(chart.background, 2601).length, 0);
  assert.deepEqual(parseChart(serializeChart(chart), 26000), chart);
  assert.deepEqual(
    editNote(chart, undefined, after.notes[0]).background,
    chart.background,
  );
  assert.equal(pointsFor(after).length, 8);
  assert.equal(skyTrack(after)(4100), skyColor(after.auroraCues, 4100));
  assert.equal(skyTrack({ ...after, background: [] })(25000), skyColor([], 0));
});
test("invalid background data is rejected before opening", () => {
  const p = { time: 10, color: "#ffffff", fade: 700 };
  for (const background of [
    {},
    [p, p],
    [{ ...p, time: 26001 }],
    [{ ...p, color: "#ccc" }],
    [{ ...p, shape: "bad" }],
    [{ ...p, strength: 101 }],
    [{ ...p, fade: -1 }],
    Array(513).fill(p),
  ])
    assert.throws(() => normalize({ ...after, background }, 26000));
});
test("blocked and damaged settings do not prevent startup", () => {
  const d = { volume: 56, offset: 0, calm: true, effects: true };
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  let saved = "{";
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: () => saved,
        setItem: (_, v) => {
          saved = v;
        },
      },
    });
    assert.deepEqual(loadSettings(d), d);
    saved = JSON.stringify({ ...d, volume: 101 });
    assert.deepEqual(loadSettings(d), d);
    assert.ok(saveSettings({ ...d, offset: -32 }));
    assert.equal(loadSettings(d).offset, -32);
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw Error("blocked");
      },
    });
    assert.equal(saveSettings(d), false);
    assert.deepEqual(loadSettings(d), d);
  } finally {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else delete globalThis.localStorage;
  }
});
