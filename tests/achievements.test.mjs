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

import { awardGroups } from "../src/award-catalog.ts";
import { awardIndex, awardModule } from "../scripts/achievement-index.mjs";

test("the player and the small Play module agree on all 35 awards", async () => {
  const source = awardModule();
  const companion = await import(
    "data:text/javascript;base64," + Buffer.from(source).toString("base64")
  );
  const rows = Object.keys(awardIndex.originals).map((id) => ({
    id,
    level: awardIndex.originals[id].split("/")[1],
    rating: 10,
    plays: 1,
    clears: 1,
    combo: 300,
    hits: 200,
    lights: true,
    fc: true,
    fcPlus: true,
    perfect: true,
    mirror: true,
    six: true,
  }));
  const flags = new Set([
    "create",
    "own-fail",
    "own-fc",
    "near",
    "fast",
    "slow",
    "watch",
  ]);
  const has = (id) => flags.has(id);
  for (const sample of [[], rows.slice(0, 4), rows]) {
    const groups = awardGroups(awardIndex, sample, has);
    assert.deepEqual(companion.awardGroups(companion, sample, has), groups);
  }
  const groups = awardGroups(awardIndex, rows, has);
  assert.deepEqual(
    groups.map(([, items]) => items.length),
    [15, 6, 7, 3, 4],
  );
  const all = groups.flatMap(([, items]) => items);
  assert.equal(new Set(all.map((a) => a.id)).size, 35);
  assert.equal(new Set(all.map((a) => a.name)).size, 35);
  assert.equal(all.filter((a) => a.hidden).length, 4);
  assert(all.every((a) => a.earned));
  assert.equal(
    awardGroups(awardIndex, [])
      .flatMap(([, items]) => items)
      .filter((a) => a.earned).length,
    0,
  );
});

test("ten clears add across modes but a high level requires a clear", () => {
  const rows = [
    { plays: 9, clears: 9, rating: 9 },
    { plays: 1, clears: 0, rating: 20, mirror: true },
  ];
  const medals = () =>
    Object.fromEntries(
      awardGroups(awardIndex, rows)[0][1].map((a) => [a.id, a]),
    );
  assert.equal(medals()["ten-clears"].value, 9);
  assert(!medals()["ten-clears"].earned);
  assert(!medals()["level-ten"].earned);
  rows.push({ plays: 1, clears: 1, rating: 10, six: true });
  assert(medals()["ten-clears"].earned);
  assert(medals()["level-ten"].earned);
  assert.equal(medals()["level-ten"].value, 10);
  const variants = Object.entries(awardIndex.originals)
    .filter(([, name]) => name === "overdrive/full")
    .map(([id]) => ({ id, plays: 1, clears: 1 }));
  assert.equal(variants.length, 4);
  const origin = awardGroups(awardIndex, variants)[1][1];
  assert.equal(origin.find((a) => a.id === "origin-charts").value, 1);
  assert.equal(origin.find((a) => a.id === "origin-songs").value, 1);
});
