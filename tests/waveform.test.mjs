import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// The web entry point loads its stylesheet as a side effect in browser builds.
const css = import.meta.resolve("@simpludify/web/style.css");
const hooks = registerHooks({
  load(url, context, next) {
    return url === css
      ? { format: "module", shortCircuit: true, source: "" }
      : next(url, context);
  },
});
const { windowPeaks, waveform, barPeak } = await import("../src/waveform.ts");
hooks.deregister();

function samples(...channels) {
  return {
    duration: channels[0].length / 8000,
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

test("overview keeps isolated right channel transients and normalizes silence", () => {
  const a = new Float32Array(480);
  const b = a.slice();
  assert.deepEqual(waveform(samples(a, b)), [0, 0]);
  a[11] = 0.25;
  b[479] = -1;
  assert.deepEqual(waveform(samples(a, b)), [0.5, 1]);
});

test("partial columns, sub-sample zoom and out-of-track windows keep their original scale", () => {
  const buffer = samples(Float32Array.of(1, 0.5, 0.25, 0.125));
  assert.deepEqual(windowPeaks(buffer, -0.125, 0.625, 3), [1, 0.5, 0.125]);
  assert.deepEqual(windowPeaks(buffer, -1, 2, 1), [1]);
  assert.deepEqual(windowPeaks(buffer, 0, 0.25, 4), [1, 0, 0.5, 0]);
  assert.deepEqual(windowPeaks(buffer, 0.5, 1, 3), [0, 0, 0]);
  assert.deepEqual(windowPeaks(buffer, -1, 0, 3), [0, 0, 0]);
});

test("a narrow canvas keeps the loudest peak in each group of bins", () => {
  const values = [0, 1, 0.25, 0, 0.5];
  assert.equal(barPeak(values, 0, 2), 1);
  assert.equal(barPeak(values, 1, 2), 0.5);
});
