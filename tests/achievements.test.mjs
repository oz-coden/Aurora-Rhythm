import test from "node:test";
import assert from "node:assert/strict";
import { specialMarks, authored, completedSong } from "../src/achievements.ts";
import { auto, score } from "../src/rules.ts";
import { readFileSync } from "node:fs";
const chart = JSON.parse(readFileSync("assets/Afterglow.arc"));
test("timing marks count successful heads independently, not holds or misses", () => {
  const hits = Array.from({ length: 30 }, () => ({
    part: "head",
    key: "Space",
    g: 0,
    dt: -6,
  }));
  const check = () => specialMarks({ hits, counts: [30, 0, 0, 1] });
  hits.push({ part: "head", key: "Space", g: 1, dt: 17 });
  assert.deepEqual(check(), ["near", "fast"]);
  hits[0].part = "hold";
  assert.deepEqual(check(), ["near"]);
  for (const hit of hits) hit.dt = 20;
  assert.deepEqual(check(), ["near", "slow"]);
  hits[1].g = 3;
  assert.deepEqual(check(), ["near"]);
});
test("authorship follows the edited note layout, including after reload", async () => {
  const store = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { setItem: (k, v) => store.set(k, v), getItem: (k) => store.get(k) },
  });
  try {
    const edited = { ...chart, notes: chart.notes.slice(1) };
    await authored("song", chart, { ...chart, metadata: {} }, "full");
    assert.equal(store.size, 0);
    await authored("song", chart, edited, "full");
    const has = (key) => store.has("aurora.award." + key);
    assert(has("create"));
    const miss = score(edited.notes, [], 26000);
    await completedSong("song", chart, "full", miss);
    assert(!has("own-fail"));
    await completedSong("song", structuredClone(edited), "full", miss);
    assert(has("own-fail"));
    await completedSong(
      "song",
      edited,
      "full",
      score(edited.notes, auto(edited.notes), 26000),
    );
    assert(has("own-fc"));
  } finally {
    delete globalThis.localStorage;
  }
});
