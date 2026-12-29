import test from "node:test";
import assert from "node:assert/strict";
import { validLine, lineY, defaultLine, travelMs } from "../src/judgment-line.ts";
test("line positions preserve the original default and allow both extremes", () => {
  assert.equal(lineY(defaultLine.lineGap), 660);
  for (const gap of [6, 60, 240]) {
    assert.ok(validLine({ lineGap: gap }));
    assert.equal(lineY(gap), 720 - gap);
  }
});
test("older settings remain valid and invalid display values are rejected", () => {
  assert.ok(validLine({}));
  for (const lineGap of [-6, 0, 7, 246, null, "60"])
    assert.equal(validLine({ lineGap }), false);
  for (const lineWeight of [3, 6, 10]) assert.ok(validLine({ lineWeight }));
  for (const lineWeight of [0, 1, 8, null, "6"])
    assert.equal(validLine({ lineWeight }), false);
});

test("note travel time follows the display speed and judgment line", () => {
  for (const [speed, ms] of [
    [50, 3882],
    [100, 1941],
    [300, 647],
    [450, 431],
    [1000, 194],
  ])
    assert.equal(Math.round(travelMs(speed, defaultLine.lineGap)), ms);
  assert.equal(Math.round(travelMs(450, 240)), 314);
  assert.equal(Math.round(travelMs(450, 6)), 467);
});
