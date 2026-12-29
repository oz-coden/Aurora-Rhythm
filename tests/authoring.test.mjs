import test from "node:test";
import assert from "node:assert/strict";
import { normalize, serializeChart } from "../src/chart.ts";
import { auto, score, units } from "../src/rules.ts";
import { playNotes, performanceKey } from "../src/performance.ts";
import {
  convertNote,
  copyRange,
  pasteRange,
  mirrorRange,
} from "../src/arrangement.ts";
import { segment } from "../src/section.ts";
import { ChartDocument } from "../src/document.ts";
import { compareLevels } from "../src/rating-check.ts";

const slide = { type: "Slide", time: 500, lane: 2, endLane: 5, duration: 900 };
const tap = { type: "Tap", time: 100, lane: 0 };
const chart = (notes = [tap, slide]) =>
  normalize(
    { formatVersion: 2, metadata: { title: "Slide", baseBpm: 120 }, notes },
    5000,
  );

test("Slides expand after lane selection and score every checkpoint", () => {
  const c = chart();
  const notes = playNotes(c, "full", true);
  assert.deepEqual(
    notes.map((n) => [n.lane, n.time]),
    [
      [2, 500],
      [3, 800],
      [4, 1100],
      [5, 1400],
    ],
  );
  assert.equal(playNotes(c, "solo").length, 1);
  assert.equal(units(c.notes), 5);
  assert.equal(score(c.notes, auto(c.notes), 5000).points, 1000000);
  assert.ok(
    score(
      notes,
      auto(notes).filter((e) => e.key !== "KeyF"),
      5000,
    ).points < 1000000,
  );
  assert.equal(segment(notes, 5000, 700, 1000).chosen.length, 4);
  assert.equal(segment(notes, 5000, 700, 1000, false), undefined);
  assert.equal(JSON.parse(serializeChart(c)).notes.length, 2);
});
test("Invalid routes, short steps, overlaps and out-of-chart ends are rejected", () => {
  for (const change of [
    { lane: 0 },
    { endLane: 2 },
    { width: 2 },
    { duration: 299 },
    { time: 4400 },
    { endLane: 7 },
  ])
    assert.throws(() => chart([{ ...slide, ...change }]));
  assert.throws(() => chart([slide, { ...tap, lane: 4, time: 1400 }]));
  assert.doesNotThrow(() => chart([slide, { ...tap, lane: 6, time: 900 }]));
});
test("Half-open range moves cues and whole slides without mutating source", () => {
  const c = chart([tap, slide, { ...tap, time: 1500, lane: 1, width: 2 }]);
  const clip = copyRange(c, 0, 1500);
  const m = mirrorRange(c, 0, 1600);
  assert.deepEqual(
    m.notes.map((n) => n.lane),
    [0, 5, 5],
  );
  assert.equal(m.notes[1].endLane, 2);
  assert.deepEqual(mirrorRange(m, 0, 1600), c);
  const pasted = pasteRange(m, clip, 2000);
  assert.deepEqual(
    pasted.auroraCues.map((n) => n.time),
    [100, 2100],
  );
  assert.equal(pasted.notes.at(-1).lane, 2);
  assert.throws(() => pasteRange(pasted, clip, 2000));
  assert.throws(() => pasteRange(c, clip, 4000));
  assert.equal(c.notes.length, 3);
});
test("Timing revisions remain independent of layout edits", () => {
  const c = chart(),
    doc = new ChartDocument(c);
  doc.editTiming([
    { time: 0, bpm: 140, speedMultiplier: 1 },
    { time: 2000, bpm: 90, speedMultiplier: 2 },
  ]);
  doc.edit("full", mirrorRange(c, 0, 1500), "notes");
  doc.editTiming("undo");
  assert.equal(doc.chart.metadata.baseBpm, 120);
  assert.equal(doc.chart.notes[1].lane, 5);
  doc.move("full", "undo");
  doc.editTiming("redo");
  assert.equal(doc.chart.notes[1].lane, 2);
  assert.equal(doc.chart.timingPoints[1].speedMultiplier, 2);
});
test("Rating consistency pools attempts within one mode and skips sparse buckets", () => {
  const p = (rating, plays, clears, six = false) => ({
    rating,
    plays,
    clears,
    six,
  });
  const rows = [
    p(3, 3, 0),
    p(3, 2, 1),
    p(4, 10, 10),
    p(6, 3, 3),
    p(6, 2, 1),
    p(3, 99, 99, true),
  ];
  assert.deepEqual(compareLevels(rows, false).reversals, ["Lv.3 → 6"]);
  assert.equal(compareLevels(rows, true).pairs, 0);
});

test("Chart credits round-trip without splitting scores or replacing timing", async () => {
  const c = chart();
  const doc = new ChartDocument(c);
  const fields = {
    title: " New ",
    artist: "A",
    author: "B",
    chartVersion: "1.0",
    targetAudio: "Local",
  };
  doc.editMetadata(fields, serializeChart);
  const saved = normalize(JSON.parse(serializeChart(doc.chart)), 5000);
  assert.deepEqual(saved.metadata, { ...c.metadata, ...fields, title: "New" });
  assert.equal(
    await performanceKey("file", saved, "full"),
    await performanceKey("file", c, "full"),
  );
  const prior = doc.chart;
  assert.throws(() => doc.editMetadata({ title: " " }, serializeChart));
  assert.throws(
    () =>
      doc.editMetadata({ title: "Other" }, () => {
        throw Error("reject");
      }),
    /reject/,
  );
  assert.equal(doc.chart, prior);
  doc.editMetadata({ title: "New", targetAudio: " " }, serializeChart);
  assert.equal("targetAudio" in doc.chart.metadata, false);
  assert.equal(doc.chart.metadata.author, "B");
});

test("converting a note retains its start and picks an available slide lane", () => {
  const c = chart([
    { ...tap, lane: 3 },
    { ...tap, lane: 4 },
    { ...tap, lane: 3, time: 400 },
  ]);
  const n = c.notes[0];
  const s = convertNote(c, n, "Slide");
  assert.deepEqual([s.time, s.lane, s.endLane, s.duration], [100, 3, 2, 299]);
  assert.equal(convertNote(c, n, "Long").duration, 300);
  assert.equal(n.type, "Tap");
  const other = chart();
  assert.throws(() => convertNote(other, other.notes[0], "Slide"), /中央/);
  const single = convertNote(other, other.notes[1], "Tap");
  assert.equal(single.endLane, undefined);
  assert.equal(single.duration, 0);
  const full = chart([
    { ...tap, lane: 6 },
    { ...tap, lane: 6, time: 300 },
  ]);
  assert.throws(() => convertNote(full, full.notes[0], "Long"), /長さ/);
});
