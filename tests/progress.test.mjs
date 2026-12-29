import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { score, auto, units } from "../src/rules.ts";
import { awardIndex } from "../scripts/achievement-index.mjs";
import { awardGroups } from "../src/award-catalog.ts";
import { estimateLevel } from "../src/rating.ts";
import { segment } from "../src/section.ts";
import { Transport } from "../src/transport.ts";
import { TimeMapping } from "@simpludify/runtime";
import { playNotes, performanceKey } from "../src/performance.ts";
import {
  rankFor,
  nextRank,
  outcome,
  distribution,
  advanceProgress,
  attempt,
  totals,
} from "../src/results.ts";

const tap = (time, lane = 1) => ({
  time,
  lane,
  type: "Tap",
  width: 1,
  duration: 0,
  color: "#00ffff",
});
const pair = [tap(300, 0), tap(600, 1)];
const hit = (at, key = "KeyS") => [
  { key, at, down: true },
  { key, at: at + 35, down: false },
];
test("rank targets advance at the threshold and stop at SSS", () => {
  assert.deepEqual(nextRank(817797), { rank: "A", remaining: 32203 });
  assert.deepEqual(nextRank(850000), { rank: "S", remaining: 80000 });
  assert.deepEqual(nextRank(989999), { rank: "SSS", remaining: 1 });
  assert.equal(nextRank(990000), undefined);
  assert.equal(nextRank(1000000), undefined);
});

test("ranks use inclusive thresholds, and a clear is independent of lighting", () => {
  for (const [i, points] of [
    0, 500000, 700000, 850000, 930000, 970000, 990000,
  ].entries()) {
    const names = ["D", "C", "B", "A", "S", "SS", "SSS"];
    assert.equal(rankFor(points), names[i]);
    if (i) assert.equal(rankFor(points - 1), names[i - 1]);
  }
  const light = outcome(score(pair, hit(300, "Space"), 2000));
  assert.deepEqual(light, {
    rank: "C",
    clear: false,
    fc: false,
    fcPlus: false,
    perfect: false,
    lights: true,
  });
  assert.equal(outcome(score([], [], 1000)).perfect, false);
  assert.equal(outcome(score([tap(400)], hit(400), 1000)).lights, false);
  assert.equal(outcome(score([tap(400)], hit(450), 1000)).fc, true);
  assert.equal(outcome(score([tap(400)], hit(450), 1000)).perfect, false);
  const held = [{ ...tap(400, 0), duration: 500, type: "Long" }];
  assert.equal(outcome(score(held, hit(400, "Space"), 2000)).lights, false);
});
test("FAST/SLOW use actual keys for wide notes and exclude misses and holds", () => {
  const ns = [
    { ...tap(400), width: 2 },
    tap(900, 3),
    tap(1300, 4),
    tap(1700, 5),
    { ...tap(2200), type: "Long", duration: 440 },
  ];
  const log = [
    ...hit(357, "KeyD"),
    ...hit(905, "KeyF"),
    ...hit(1401, "KeyJ"),
    ...hit(1875, "KeyK"),
    ...hit(2200),
  ];
  const d = distribution(score(ns, log, 3000));
  assert.deepEqual([d.fast, d.steady, d.slow, d.holdErrors], [1, 2, 1, 1]);
  assert.deepEqual(d.bins, [0, 1, 0, 2, 0, 0, 1]);
  assert.equal(d.lanes.find((l) => l.lane === 2).fast, 1);
  assert.equal(d.weak.lane, 5);
  assert.equal(d.mean, 15.75);
  assert.equal(distribution(score(ns, [], 3000)).mean, null);
});
test("all playable six-key charts use only the central notes and independent replay identities", async () => {
  for (const [title, counts] of [
    ["Afterglow", [0, 29, 48, 106]],
    ["NightCurrent", [0, 41, 72, 169]],
  ]) {
    const c = JSON.parse(readFileSync("assets/" + title + ".arc"));
    const before = structuredClone(c);
    for (const [i, l] of ["solo", "normal", "full", "veryHard"].entries()) {
      const ns = playNotes(c, l, true);
      assert.deepEqual(
        ns,
        playNotes(c, l).filter((n) => n.lane !== 0),
      );
      assert.equal(ns.length, counts[i]);
      if (ns.length) {
        const r = score(ns, auto(ns), c.chartEndTime + 450);
        assert.equal(r.max, units(ns));
        assert.equal(r.points, 1e6);
        assert.equal(outcome(r).lights, false);
        assert.ok(estimateLevel(ns));
      }
      assert.equal(
        await performanceKey(title, c, l),
        await performanceKey(title, c, l, false),
      );
      assert.notEqual(
        await performanceKey(title, c, l, true),
        await performanceKey(title, c, l),
      );
    }
    assert.deepEqual(before, c);
  }
});
test("lifetime marks outlive a higher score and apply equally to imported layouts", () => {
  const first = attempt(
    score(pair, [...hit(350, "Space"), ...hit(650)], 2000),
    "Local",
    "full",
    false,
    10,
    1,
  );
  const a = advanceProgress("x", undefined, first);
  const b = advanceProgress("x", a, {
    ...first,
    points: 920000,
    fc: false,
    lights: false,
    at: 2,
  });
  assert.equal(b.fc, true);
  assert.equal(b.lights, true);
  assert.equal(b.points, 920000);
  const other = advanceProgress(
    "y",
    undefined,
    attempt(score(pair, auto(pair), 2000), "Other", "normal", false, 3, 3),
  );
  const sum = totals([b, other]);
  assert.deepEqual(sum, {
    plays: 3,
    clears: 3,
    hits: 6,
    combo: 2,
    fullCombos: 2,
    perfect: 1,
    highest: 10,
    lights: 2,
  });
  const earned = awardGroups(awardIndex, [b, other])[0][1]
    .filter((a) => a.earned)
    .map((a) => a.id);
  assert.deepEqual(
    earned.filter((id) =>
      [
        "clear",
        "ten-clears",
        "hits-1000",
        "combo-100",
        "fc",
        "level-ten",
        "lights",
        "aa",
      ].includes(id),
    ),
    ["fc", "aa", "clear", "level-ten", "lights"],
  );
});
test("A–B practice includes intersecting holds without adding surrounding taps", () => {
  const ns = [
    { ...tap(200), duration: 550, type: "Long" },
    tap(450, 2),
    tap(600, 2),
    { ...tap(900, 3), duration: 900, type: "Long" },
    tap(1200, 4),
    tap(2000, 2),
  ];
  const r = segment(ns, 2000, 500, 1200);
  assert.deepEqual([r.start, r.stop], [200, 1800]);
  assert.deepEqual(
    r.chosen.map((n) => n.time),
    [200, 600, 900],
  );
  assert.equal(segment(ns, 2000, 1500, 1200), undefined);
  assert.equal(segment(ns, 2000, NaN, 1000), undefined);
  assert.equal(segment(ns, 2000, 1000, 1010), undefined);
  assert.equal(segment([tap(250)], 2000, 400, 1000), undefined);
  assert.ok(segment(ns, 2000, 1700, 2000).chosen.includes(ns.at(-1)));
});

test("practice schedules the decoded track once and uses the voice clock through the tail", async () => {
  const original = {
    value: { duration: 90 },
    status: "ready",
    ready: Promise.resolve(),
    release() {},
  };
  const calls = [];
  let voice;
  const game = {
    engine: { scene: {} },
    audio: {
      state: "running",
      async unlock() {
        return true;
      },
      play(track, options) {
        assert.equal(track, original);
        calls.push(options);
        const mapping = new TimeMapping({
          sourceTime: 20 + options.delay,
          localTime: options.offset,
          rate: Math.fround(options.playbackRate),
        });
        voice = {
          scheduled: Promise.resolve(mapping),
          timeline: mapping,
          state: "playing",
          stop() {},
        };
        return voice;
      },
    },
  };
  const transport = new Transport(game, "", 0.4);
  transport.select(original);
  for (const rate of [0.5, 0.65, 0.95, 1]) {
    assert.ok(await transport.play(89850, 90100, 1250, rate));
    const options = calls.at(-1);
    assert.equal(options.playbackRate, rate);
    assert.equal(options.delay, 1.25);
    assert.equal(options.offset, 89.85);
    assert.equal(options.endAt, 90);
    assert.equal(options.duration, undefined);
    assert.ok(
      Math.abs(options.fadeOut - Math.min(0.08, 0.15 / rate / 3)) < 1e-9,
    );
    assert.equal(transport.time(21.25), 89850);
    assert.ok(Math.abs(transport.time(21.15) - (89850 - 100 * rate)) < 0.001);
    voice.timeline = undefined;
    voice.state = "ended";
    assert.ok(transport.active);
    assert.ok(Math.abs(transport.time(21.25 + 0.6 / rate) - 90450) < 0.001);
    transport.stop();
    assert.ok(!transport.active);
  }
  assert.equal(calls.length, 4);
  transport.dispose();
});
