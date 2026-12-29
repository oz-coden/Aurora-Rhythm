import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ChartDocument } from "../src/document.ts";
import { auto, createJudge, score } from "../src/rules.ts";
import { lightProgress, outcome } from "../src/results.ts";
import { PlaybackSession, selection } from "../src/session.ts";

const tap = (time, lane = 1) => ({
  time,
  lane,
  type: "Tap",
  width: 1,
  duration: 0,
  color: "#00ffff",
});
const hold = (at, length, lane = 1) => ({
  ...tap(at, lane),
  type: "Long",
  duration: length,
});
const sample = JSON.parse(readFileSync("assets/Afterglow.arc", "utf8"));

test("trial selects heads first, ignoring both judgment padding and notes in extended audio", () => {
  const chart = [
    hold(3500, 2000),
    tap(3999, 3),
    tap(4000, 2),
    tap(4020, 4),
    tap(5000, 0),
    tap(6000, 5),
  ];
  const request = { kind: "editor", from: 0, to: 4000 };
  const part = selection(chart, 6000, request);
  assert.deepEqual(part.chosen, chart.slice(0, 2));
  assert.equal(part.stop, 5500);
  assert.equal(selection(chart.slice(2), 6000, request), undefined);
  assert.equal(
    selection(chart, 6000, { ...request, from: 2000, to: 6000 }).chosen.at(-1),
    chart.at(-1),
  );
  const ns = [hold(1000, 2000), tap(2500, 3)];
  assert.deepEqual(
    selection(ns, 6000, { ...request, from: 2000, to: 6000 }).chosen,
    [ns[1]],
  );
  assert.deepEqual(
    selection(ns, 6000, { kind: "practice", plan: { from: 2000, to: 2700 } })
      .chosen,
    ns,
  );
});

test("only the first completion of a manual run produces a take, independent of drawing", () => {
  const events = auto(sample.notes);
  for (const request of [
    { kind: "manual" },
    { kind: "demo" },
    { kind: "editor", from: 0, to: 4000 },
    { kind: "practice", plan: { from: 0, to: 4000, rate: 0.5 } },
    { kind: "focus", center: 1000, automatic: false },
    { kind: "replay", take: { events }, cinema: true },
  ]) {
    const part = selection(sample.notes, sample.chartEndTime, request);
    const s = new PlaybackSession(part, request, 20);
    assert.equal(s.input("Space", true, 0), false);
    assert.ok(s.begin());
    for (const e of auto(part.chosen))
      s.input(e.key, e.down, e.at + s.correction);
    const completed = s.advance(s.end);
    assert.equal(s.result.points, 1000000);
    assert.equal(!!completed, request.kind === "manual");
    if (completed) assert.deepEqual(completed.events, events);
    assert.equal(s.advance(s.end), undefined);
    assert.equal(s.input("Space", true, 0), false);
    assert.equal(s.begin(), false);
  }
  const cancelled = new PlaybackSession(
    { start: 0, stop: 4000, chosen: [] },
    { kind: "manual" },
  );
  cancelled.cancel();
  assert.equal(cancelled.begin(), false);
  assert.equal(cancelled.advance(9999), undefined);
});

test("late inputs restore active holds, aliases, early hits, stray counts and ties", () => {
  const notes = [
    tap(300),
    { ...hold(500, 2000, 0), requireRelease: true },
    tap(700, 2),
    tap(1100, 2),
    tap(1200, 4),
    tap(1930, 6),
    tap(2500, 2),
  ];
  const log = auto(notes);
  for (const at of [700, 800, 900, 1850])
    log.push(
      { at, down: true, key: "KeyF" },
      { at: at + 20, down: false, key: "KeyF" },
    );
  log.push(
    { at: 1250, down: true, key: "ShiftLeft" },
    { at: 1350, down: false, key: "ShiftLeft" },
  );
  const judge = createJudge(notes);
  const seen = [];
  for (const e of log.sort((a, b) => a.at - b.at)) {
    judge.at(e.at + 150);
    judge.add(e);
    seen.push(e);
    const now = e.at + 165;
    assert.deepEqual(judge.at(now), score(notes, seen, now));
  }
  for (const t of [3200, 3100, 2700, 1100, 100, 3100])
    assert.deepEqual(judge.at(t), score(notes, seen, t));
});

test("a short rewind reuses the committed prefix and corrects a miss at equal hit count", () => {
  const notes = Array.from({ length: 12000 }, (_, i) =>
    tap(i * 50, 1 + (i % 6)),
  );
  const j = createJudge(notes);
  const earlier = j.at(540001);
  const prefix = earlier.hits[0];
  const count = earlier.hits.length;
  assert.equal(earlier.ns[10796].headGrade, 3);
  const log = [{ key: "KeyF", at: 539800, down: true }];
  j.add(log[0]);
  const result = j.at(540001);
  assert.equal(result.hits[0], prefix);
  assert.equal(result.hits.length, count);
  assert.equal(result.ns[10796].headGrade, 0);
  assert.deepEqual(result, score(notes, log, 540001));
});

test("a missed hold does not revoke its successful head or award light completion", () => {
  const r = score(
    [hold(500, 1000, 0)],
    [
      { at: 500, key: "Space", down: true },
      { at: 545, key: "Space", down: false },
    ],
    2000,
  );
  assert.deepEqual(lightProgress(r), {
    heads: 1,
    holds: 1,
    struck: 1,
    sustained: 0,
  });
  assert.equal(outcome(r).lights, false);
});

test("layout, linked light and shared background histories branch independently", () => {
  const doc = new ChartDocument(sample);
  const notes = sample.notes.slice(0, -1);
  const points = [{ time: 123, fade: 1, color: "#123456" }];
  doc.edit("full", { ...sample, notes }, "notes");
  doc.editBackground(points);
  doc.edit("veryHard", { ...sample.veryHard, notes: [] }, "notes");
  assert.ok(doc.move("full", "undo"));
  assert.equal(doc.chart.background, points);
  assert.equal(doc.chart.notes, sample.notes);
  assert.equal(doc.chart.veryHard.notes.length, 0);
  assert.ok(doc.moveBackground("undo"));
  assert.deepEqual(doc.chart.background, sample.background);
  assert.ok(doc.move("full", "redo"));
  assert.ok(doc.move("veryHard", "undo"));
  assert.equal(doc.chart.notes, notes);
  assert.equal(doc.chart.veryHard.notes, sample.veryHard.notes);
  doc.edit("full", { notes, auroraCues: [] }, "lights");
  assert.ok(doc.layoutStatus("full").lights);
  assert.ok(doc.move("full", "undo"));
  doc.edit("full", sample, "notes");
  assert.ok(!doc.layoutStatus("full").canRedo);
  assert.ok(doc.moveBackground("redo"));
  assert.equal(doc.chart.background, points);
});

test("pause freezes the score, preserves a re-gripped hold and yields one replayable take", () => {
  for (const regrip of [false, true]) {
    const chosen = [hold(500, 2000), tap(3000)];
    const s = new PlaybackSession(
      { chosen, start: 0, stop: 4000 },
      { kind: "manual" },
      30,
    );
    s.begin();
    s.input("KeyS", true, 530);
    s.advance(1230);
    const points = s.result.points;
    assert.ok(s.pause());
    assert.equal(s.pause(), false);
    assert.equal(s.input("KeyS", false, 1500), false);
    assert.equal(s.advance(10000), undefined);
    assert.equal(s.time, 1230);
    assert.equal(s.resume(2200), false);
    assert.ok(s.resume());
    s.advance(230);
    assert.equal(s.resumeIn, 1000);
    assert.equal(s.result.points, points);
    if (regrip) s.input("KeyS", true, 330);
    s.advance(1300);
    if (regrip) s.input("KeyS", false, 2530);
    s.input("KeyS", true, 3030);
    s.input("KeyS", false, 3100);
    const take = s.advance(s.end);
    assert.equal(take.result.points, regrip ? 1000000 : 666667);
    assert.equal(take.events.length, 4);
    assert.equal(take.events[1].at, regrip ? 2500 : 1200);
    assert.deepEqual(score(chosen, take.events, s.end).hits, take.result.hits);
    assert.equal(s.advance(s.end), undefined);
  }
});

test("demo seeks rebuild both directions without creating a manual take", () => {
  const chosen = [tap(200), tap(1200), tap(2200)];
  const s = new PlaybackSession(
    { chosen, start: 0, stop: 3000 },
    { kind: "demo" },
  );
  s.begin();
  for (const [time, expected] of [
    [2000, 2],
    [400, 1],
    [0, 0],
    [2500, 3],
  ]) {
    assert.ok(s.pause());
    assert.ok(s.resume(time));
    assert.equal(s.time, time);
    assert.equal(s.result.combo, expected);
  }
  assert.equal(s.advance(s.end), undefined);
  assert.equal(s.result.points, 1000000);
});

test("practice uses real countdown seconds and retries the original selection", () => {
  for (const request of [
    { kind: "practice", plan: { from: 400, to: 2200, rate: 0.5 } },
    { kind: "focus", center: 1100, automatic: false },
  ]) {
    const s = new PlaybackSession(
      { chosen: [tap(800)], start: 400, stop: 2200 },
      request,
    );
    s.begin();
    s.advance(1100);
    s.pause();
    assert.equal(s.resume(0), false);
    s.resume();
    s.advance(600);
    assert.equal(s.resumeIn, request.kind === "practice" ? 1000 : 500);
    assert.equal(s.advance(s.end), undefined);
    assert.deepEqual(s.retrySection, request);
  }
});

test("manual play trims the outro without truncating a hold or its judgment window", () => {
  const chosen = [{ ...hold(1000, 4000), requireRelease: true }, tap(2000, 2)];
  const section = { start: 0, stop: 26000, chosen };
  const run = new PlaybackSession(section, { kind: "manual", quickFinish: true }, 200);
  assert.equal(run.stop, 5300);
  assert.equal(run.end, 5750);
  run.begin();
  for (const e of auto(chosen)) run.input(e.key, e.down, e.at + 200);
  assert.equal(run.advance(5749), undefined);
  assert.equal(run.advance(5750).result.points, 1000000);
  assert.equal(run.advance(26000), undefined);
  const short = new PlaybackSession({ ...section, stop: 5000 }, { kind: "manual", quickFinish: true });
  assert.equal(short.end, 5450);
});

test("Afterglow ends promptly in manual play and retains its outro for listening", () => {
  const section = { chosen: sample.notes, start: 0, stop: sample.chartEndTime };
  assert.equal(new PlaybackSession(section, { kind: "manual" }).end, 26450);
  assert.equal(new PlaybackSession(section, { kind: "manual", quickFinish: true }).end, 22750);
  for (const request of [
    { kind: "demo" },
    { kind: "replay", take: { events: [] }, cinema: true },
    { kind: "practice", plan: { rate: 1 } },
    { kind: "editor", from: 0, to: 26000 },
  ]) assert.equal(new PlaybackSession(section, request).stop, 26000);
});
