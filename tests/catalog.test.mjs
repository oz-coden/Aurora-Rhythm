import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estimateLevel } from "../src/rating.ts";
import { parseChart } from "../src/chart.ts";
import { playNotes, validTake } from "../src/performance.ts";
import { score, auto } from "../src/rules.ts";
for (const [name, seconds, bpms] of [
  ["PrismDrift", 45, [128]],
  ["TimeFracture", 60, [160, 80, 160]],
  ["AuroraOverdrive", 75, [175, 200]],
  ["TidalCircuit", 49, [180]],
  ["EmberFestival", 51, [192]],
  ["VelvetVoltage", 58.6, [200]],
  ["RiftHammer", 62.1, [220]],
  ["AuroraSingularity", 76.4, [240, 300]],
]) {
  test(
    name + " has complete slide paths, lighting and replayable arrangements",
    () => {
      const c = parseChart(
        readFileSync("assets/" + name + ".arc", "utf8"),
        seconds * 1000,
      );
      assert.equal(c.chartEndTime, seconds * 1000);
      assert.equal(c.metadata.targetAudio, name + ".mp3");
      assert.deepEqual(
        c.timingPoints.map((p) => p.bpm).filter((v, i, a) => v !== a[i - 1]),
        bpms,
      );
      assert.ok(c.background.length > 4);
      for (const layout of [c, c.veryHard]) {
        assert.ok(
          layout.notes.some((n) => n.type === "Slide" && n.endLane > n.lane),
        );
        assert.ok(
          layout.notes.some((n) => n.type === "Slide" && n.endLane < n.lane),
        );
      }
      for (const six of [false, true])
        for (const mirror of [false, true]) {
          let count = 0;
          for (const level of ["solo", "normal", "full", "veryHard"]) {
            if (six && level === "solo") continue;
            const notes = playNotes(c, level, six, mirror);
            assert.ok(notes.length > count);
            count = notes.length;
            const events = auto(notes),
              end = c.chartEndTime + 450;
            const { points, max } = score(notes, events, end);
            assert.equal(points, 1e6);
            assert.ok(
              validTake({ judging: 3, at: 1, events, points, max }, notes, end),
            );
          }
        }
    },
  );
}

test("Ignition ends with a tempo change and a higher peak difficulty than Origin", () => {
  const boss = (name) =>
    JSON.parse(readFileSync("assets/" + name + ".arc", "utf8"));
  const previous = boss("AuroraOverdrive");
  const finale = boss("AuroraSingularity");
  assert.equal(finale.timingPoints.at(-1).time, 56000);
  const rating = (song) => estimateLevel(playNotes(song, "veryHard")).level;
  assert.ok(rating(finale) > rating(previous));
});
