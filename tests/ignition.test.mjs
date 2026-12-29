import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { catalog } from "../scripts/catalog.mjs";
import { arrange, playNotes } from "../src/performance.ts";
import { mirrorNote } from "../src/slides.ts";
import { keys, score } from "../src/rules.ts";

// A thumb stays on its half of the screen. Space can be taken at either
// edge. A drag is one continuous gesture up to and including its last lane.
function checkThumbs(notes) {
  let states = [
    [
      { at: -1000, lane: 0 },
      { at: -1000, lane: 7 },
    ],
  ];
  for (const n of notes) {
    const next = new Map();
    for (const lane of n.lane ? [n.lane] : [0, 7]) {
      const side = lane <= 3 ? 0 : 1;
      const end = n.endLane ?? lane;
      assert.equal(end <= 3, lane <= 3);
      for (const state of states) {
        const prev = state[side];
        // Chart design budget in ms, including lift and horizontal travel.
        if (n.time - prev.at < 110 + 20 * Math.abs(lane - prev.lane)) continue;
        const pair = state.slice();
        pair[side] = { at: n.time + n.duration, lane: end };
        next.set(JSON.stringify(pair), pair);
      }
    }
    assert.ok(next.size, "No two-thumb route at " + n.time + " ms");
    states = [...next.values()];
  }
}

function checkHands(notes) {
  const released = Array(7).fill(-1000);
  const last = [-1000, -1000];
  for (const { lane, time, duration } of notes) {
    assert.ok(time - released[lane] >= 130, "Key recovery at " + time + " ms");
    if (lane) {
      const hand = lane <= 3 ? 0 : 1;
      assert.ok(time - last[hand] >= 100, "Same hand at " + time + " ms");
      last[hand] = time;
    }
    released[lane] = time + (duration || 80);
    assert.ok(
      released.filter((t) => t > time).length <= 3,
      "Active fingers at " + time + " ms",
    );
  }
}
for (const [, name] of catalog.ignition) {
  const c = JSON.parse(readFileSync("assets/" + name + ".arc"));
  test(
    name +
      " has a two-thumb route through HARD and bounded hand load on VERY HARD",
    () => {
      for (const level of ["solo", "normal", "full"]) {
        const gestures = arrange(c.notes, level);
        checkThumbs(gestures);
        checkThumbs(gestures.map(mirrorNote));
      }
      checkHands(playNotes(c, "veryHard"));
    },
  );
  test(
    name +
      " accepts alternating early and late strikes with finite press lengths",
    () => {
      const names = Object.keys(keys);
      for (const level of ["solo", "normal", "full", "veryHard"]) {
        const notes = playNotes(c, level);
        for (const sign of [-1, 1]) {
          const events = notes
            .flatMap((n, i) => {
              const key = names.find((k) => keys[k] === n.lane);
              const at = n.time + sign * (i % 2 ? 30 : -30);
              return [
                { key, at, down: true },
                { key, at: at + (n.duration || 65), down: false },
              ];
            })
            .sort((a, b) => a.at - b.at);
          assert.equal(score(notes, events, c.chartEndTime + 450).points, 1e6);
        }
      }
    },
  );
}
