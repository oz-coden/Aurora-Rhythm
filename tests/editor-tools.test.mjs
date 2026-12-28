import test from "node:test";
import assert from "node:assert/strict";
import { windowPeaks, estimateTempo } from "../src/audio-analysis.ts";
import { timelineMap } from "../src/timing.ts";
import { quantizeRange } from "../src/arrangement.ts";
import { normalize } from "../src/chart.ts";
import { selection } from "../src/session.ts";
import { ChartDocument } from "../src/document.ts";

function samples(...channels) {
  return {
    sampleRate: 8000,
    numberOfChannels: channels.length,
    length: channels[0].length,
    getChannelData: (i) => channels[i],
  };
}
test("detail waveform includes both channels and preserves silence outside the source", () => {
  const a = new Float32Array(1600),
    b = a.slice();
  a[5] = 0.5;
  b[1200] = -1;
  assert.deepEqual(windowPeaks(samples(a, b), -100, 300, 4), [0, 0.5, 1, 0]);
  assert.deepEqual(windowPeaks(samples(a, b), 100, 200, 2), [0, 1]);
});
test("tempo suggestions use the selected audio interval, including the right channel, and skip silence", () => {
  const data = new Float32Array(16000 * 8);
  assert.equal(estimateTempo(samples(data), 0, 16000), undefined);
  for (const bpm of [60, 90, 120, 132, 144, 175, 200]) {
    data.fill(0);
    for (let t = 8.2; t < 16; t += 60 / bpm)
      data.fill(0.6, Math.round(t * 8000), Math.round(t * 8000) + 70);
    const source = samples(new Float32Array(data.length), data);
    assert.equal(estimateTempo(source, -100, 8000), undefined);
    assert.equal(estimateTempo(source, 8000, 16000), bpm);
    assert.equal(estimateTempo(source, 14000, 17000), undefined);
  }
});
const tap = (time, lane = 0) => ({ time, lane, type: "Tap" });
const chart = (notes) =>
  normalize(
    {
      formatVersion: 2,
      metadata: { title: "Example", baseBpm: 120 },
      notes,
      timingPoints: [
        { time: 0, bpm: 120 },
        { time: 1100, bpm: 150 },
      ],
      veryHard: { notes: [tap(99)] },
    },
    6000,
  );
test("range snapping follows subdivisions across a tempo change and moves cues in one reversible edit", () => {
  const c = chart([
    tap(82),
    tap(1010, 3),
    { time: 1310, type: "Long", lane: 1, duration: 520 },
    tap(1511),
  ]);
  c.auroraCues[0].strength = 41;
  const map = timelineMap(c.timingPoints),
    doc = new ChartDocument(c);
  assert.deepEqual(map.beats(900, 1450, 4), [1000, 1100, 1200, 1300, 1400]);
  const next = quantizeRange(c, 82, 1511, (t) => map.snap(t, 4));
  assert.equal(next.count, 3);
  doc.edit("full", next.chart, "notes");
  assert.deepEqual(
    doc.chart.notes.map((n) => n.time),
    [125, 1000, 1300, 1511],
  );
  assert.equal(doc.chart.notes[2].duration, 520);
  assert.equal(doc.chart.auroraCues[0].time, 125);
  assert.equal(doc.chart.auroraCues[0].strength, 41);
  assert.equal(doc.chart.veryHard, c.veryHard);
  assert.ok(doc.move("full", "undo"));
  assert.deepEqual(doc.chart, c);
});
test("conflicts and holds past the end reject the whole edit", () => {
  const c = chart([
    tap(99),
    tap(123),
    { time: 5709, type: "Long", lane: 1, duration: 290 },
  ]);
  const before = structuredClone(c);
  assert.throws(() => quantizeRange(c, 0, 110, () => 123), /重な/);
  assert.throws(() => quantizeRange(c, 5000, 6000, () => 5800), /長さ/);
  assert.throws(() => quantizeRange(c, 0, 0, (t) => t));
  assert.deepEqual(c, before);
});
test("trial play respects zoomed windows including the last millisecond", () => {
  const c = chart([tap(250), tap(1000), tap(5600), tap(6000)]);
  const trial = (from, to) =>
    selection(c.notes, 6000, { kind: "editor", from, to }).chosen;
  assert.deepEqual(trial(0, 1000), c.notes.slice(0, 1));
  assert.deepEqual(trial(5000, 6000), c.notes.slice(2));
  assert.deepEqual(trial(0, 6000), c.notes);
});
