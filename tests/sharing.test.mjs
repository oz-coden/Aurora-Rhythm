import assert from "node:assert/strict";
import test from "node:test";
import { normalize, parseChart } from "../src/chart.ts";
import { compareAudio, sharedChart } from "../src/sharing.ts";
import { chartWave, Transport } from "../src/transport.ts";
import { TimeMapping } from "@simpludify/runtime";

const recording = { durationMs: 6000, sha256: "a".repeat(64) };
const data = {
  formatVersion: 2,
  metadata: {
    title: "Original",
    baseBpm: 100,
    artist: "artist",
    author: "author",
    chartVersion: "2",
    targetAudio: "secret.wav",
    custom: "secret",
  },
  chartEndTime: 6000,
  timingPoints: [{ time: 0, bpm: 100, custom: "secret" }],
  notes: [
    {
      type: "Tap",
      lane: 0,
      time: 20,
      custom: "secret",
      endLane: { data: "secret" },
    },
  ],
  auroraCues: [
    {
      time: 20,
      shape: "rain",
      strength: 40,
      color: "#ffee00",
      custom: "secret",
    },
  ],
  veryHard: {
    notes: [{ type: "Slide", lane: 1, endLane: 4, time: 100, duration: 900 }],
    custom: "secret",
  },
  background: [{ time: 0, color: "#114433", fade: 300, custom: "secret" }],
  extra: "secret",
};
test("shared ARC contains both layouts and only public fields, with optional file identity", () => {
  const c = normalize(data, 6000);
  for (const hash of [true, false]) {
    const text = sharedChart(c, recording, "  Public  ", hash);
    assert.doesNotMatch(text, /secret|targetAudio/);
    const next = parseChart(text, 6000);
    assert.equal(
      next.metadata.audioSha256,
      hash ? recording.sha256 : undefined,
    );
    assert.equal(next.metadata.audioDurationMs, 6000);
    assert.equal(next.metadata.title, "Public");
    assert.equal(next.auroraCues[0].shape, "rain");
    assert.equal(next.veryHard.notes[0].endLane, 4);
    assert.deepEqual(next.background, c.background);
    assert.equal(next.metadata.chartVersion, "2");
  }
  assert.equal(c.metadata.title, "Original");
  assert.equal(c.metadata.targetAudio, "secret.wav");
  assert.throws(() => sharedChart(c, recording, " ", true));
});
test("matching hashes and optional duration use separate checks with a 100 ms tolerance", () => {
  const shared = sharedChart(normalize(data, 6000), recording, "Public", true);
  const c = parseChart(shared, 5000);
  assert.equal(compareAudio(c, recording).warning, false);
  const other = { sha256: "b".repeat(64), durationMs: 5000 };
  assert.equal(
    compareAudio(c, { ...recording, sha256: other.sha256 }).warning,
    true,
  );
  assert.equal(
    compareAudio(c, { ...recording, durationMs: 6100 }).warning,
    false,
  );
  assert.equal(
    compareAudio(c, { ...recording, durationMs: 6101 }).warning,
    true,
  );
  assert.equal(
    parseChart(sharedChart(c, other, "Re-share", true), 5000).metadata
      .audioSha256,
    recording.sha256,
  );
  assert.throws(() => parseChart(shared, 3000), /終了時刻/);
  assert.throws(() => normalize(data, 5000), /終了時刻/);
  for (const bad of [
    { audioDurationMs: -1 },
    { audioDurationMs: 1.5 },
    { audioDurationMs: 600001 },
    { audioSha256: "abc" },
    { audioSha256: 42 },
  ]) {
    assert.throws(() =>
      normalize({ ...data, metadata: { ...data.metadata, ...bad } }, 6000),
    );
  }
});
test("waveform uses the chart clock and pads both ends with silence", () => {
  const peaks = [1, 2, 3, 4];
  assert.deepEqual(chartWave(peaks, 400, 400, 100), [2, 3, 4, 0]);
  assert.deepEqual(chartWave(peaks, 400, 400, -100), [0, 1, 2, 3]);
  assert.deepEqual(chartWave(peaks, 400, 200, 100), [2, 3]);
});
test("audio alignment maps event times back to chart time through slow lead-in, seeks and silent tails", async () => {
  let call;
  const game = {
    engine: {},
    audio: {
      state: "running",
      unlock: async () => true,
      play(_, options) {
        call = options;
        const timeline = new TimeMapping({
          sourceTime: 10 + options.delay,
          localTime: options.offset,
          rate: options.playbackRate,
        });
        return {
          timeline,
          scheduled: Promise.resolve(timeline),
          state: "playing",
          stop() {},
        };
      },
    },
  };
  const t = new Transport(game, "", 0.5);
  t.select({ status: "ready", value: { duration: 6 }, release() {} });
  for (const rate of [1, 0.5]) {
    for (const [shift, from, until, offset, wait, seconds] of [
      [300, 1000, 2000, 1.3, 0, 1],
      [-300, 0, 2000, 0, 0.3, 1.7],
      [-300, 500, 2000, 0.2, 0, 1.5],
      [300, 5000, 6000, 5.3, 0, 0.7],
      [300, 5900, 6000, 0, 0, 0.05],
      [-300, 0, 200, 0, 0, 0.05],
    ]) {
      t.songOffset = shift;
      assert.ok(await t.play(from, until, 1000, rate));
      assert.equal(call.delay, 1 + wait / rate);
      assert.equal(call.offset, offset);
      assert.ok(Math.abs(call.endAt - offset - seconds) < 1e-9);
      assert.equal(call.duration, undefined);
      assert.equal(call.volume, seconds === 0.05 ? 0 : 0.5);
      for (const ms of [-100, 0, 200, until - from]) {
        assert.ok(
          Math.abs(t.time(11 + ms / (rate * 1000)) - from - ms) < 0.001,
        );
      }
    }
  }
});
