import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    acceptDownloads: true,
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.context().setOffline(true);
  const q = (id) => p.locator("#" + id),
    click = (id) => q(id).click();
  const exported = async () => {
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      click("exportChart"),
    ]);
    return JSON.parse(readFileSync(await d.path(), "utf8"));
  };
  await p.goto(pathToFileURL(process.cwd() + "/dist/index.html").href);
  await click("openEditors");
  await click("chartEdit");
  await p.click("#timingTools summary");
  await click("detectBpm");
  const suggestion = p.locator("#tempoResult button").first();
  assert.match(await suggestion.innerText(), /^(119|120|121) BPM$/);
  const half = parseInt(await suggestion.innerText(), 10) / 2;
  await p.locator("#tempoResult button").nth(1).click();
  assert.equal((await exported()).metadata.baseBpm, 120);
  await click("tempoPut");
  assert.equal((await exported()).metadata.baseBpm, half);
  await click("tempoUndo");
  assert.equal((await exported()).metadata.baseBpm, 120);
  await p.evaluate(() => {
    let t = 5000;
    const original = performance.now;
    try {
      performance.now = () => t;
      for (let i = 0; i < 4; i++) {
        document.getElementById("tapBpm").click();
        t += 400;
      }
    } finally {
      performance.now = original;
    }
  });
  assert.equal(await suggestion.innerText(), "150 BPM");
  await p.click("#timingTools summary");
  await click("editorClose");
  await click("openTrack");
  await click("fileTracksTab");
  const notes = [
    { time: 109, type: "Tap", lane: 0 },
    { time: 510, type: "Tap", lane: 2 },
  ];
  await q("chartFile").setInputFiles({
    name: "a.arc",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        formatVersion: 2,
        metadata: { title: "Timing", baseBpm: 120 },
        chartEndTime: 9000,
        notes,
      }),
    ),
  });
  await click("importTrack");
  await click("openEditors");
  await click("chartEdit");
  await q("zoom").selectOption("1000");
  assert.equal(await q("rangeLabel").innerText(), "0.000 – 1.000 s");
  assert.equal(await p.locator("#glyphs i").count(), 8);
  await p.waitForFunction(() => {
    const c = document.querySelector("#detailWave");
    return c
      .getContext("2d")
      .getImageData(0, 0, c.width, c.height)
      .data.some((x) => x);
  });
  await click("detailWave");
  assert.equal(await q("when").inputValue(), "500");
  assert.equal((await exported()).notes.length, 2);
  await p.click("#rangeTools summary");
  await click("visibleRange");
  await click("quantize");
  const aligned = await exported();
  assert.deepEqual(
    aligned.notes.map((n) => n.time),
    [125, 500],
  );
  assert.equal(aligned.auroraCues[0].time, 125);
  await click("noteUndo");
  assert.deepEqual(
    (await exported()).notes.map((n) => n.time),
    [109, 510],
  );
  await q("snap").selectOption("0");
  await click("quantize");
  assert.match(await q("editHint").innerText(), /自由/);
  assert.ok(
    await q("editor").evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
  );
  await q("zoom").selectOption("8000");
  await click("ahead");
  assert.equal(await q("rangeLabel").innerText(), "1.000 – 9.000 s");
  await p.setViewportSize({ width: 844, height: 390 });
  assert.ok(
    await q("editor").evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
  );
  await click("newVeryHard");
  assert.ok(await q("detectBpm").isEnabled());
  await p.setViewportSize({ width: 390, height: 844 });
  await q("snap").selectOption("4");
  await q("seek").fill("1000");
  assert.equal(await q("rangeLabel").innerText(), "1.000 – 9.000 s");
  const original = await exported();
  await click("liveEntry");
  const running = async () => {
    await p.waitForFunction(() =>
      document.getElementById("entryTime").textContent.startsWith("00:"),
    );
    // Exercise input inside the take, away from the exact lead-in boundary.
    await p.waitForTimeout(180);
  };
  await running();
  await p.keyboard.down("d");
  await p.keyboard.press("Space");
  await p.locator("#entryKeys button[data-lane='4']").tap();
  await p.waitForTimeout(400);
  await p.keyboard.up("d");
  await p.keyboard.press("Escape");
  await q("entryApply").waitFor();
  assert.equal(await q("entryCount").textContent(), "3 NOTES");
  assert.ok(
    await q("entry").evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
  );
  await q("entrySnap").check();
  await click("entryApply");
  const updated = await exported();
  assert.deepEqual(updated.notes, original.notes);
  const added = updated.veryHard.notes.filter((n) => n.time >= 1000);
  assert.deepEqual(added.map((n) => n.lane).sort(), [0, 2, 4]);
  assert.ok(added.every((n) => n.time % 125 === 0));
  assert.equal(added.find((n) => n.lane === 2).type, "Long");
  assert.equal(
    updated.veryHard.auroraCues.length,
    original.veryHard.auroraCues.length + 1,
  );
  await click("noteUndo");
  assert.deepEqual((await exported()).veryHard, original.veryHard);
  await click("noteRedo");
  assert.deepEqual((await exported()).veryHard, updated.veryHard);
  await click("liveEntry");
  await running();
  await p.keyboard.press("l");
  await p.evaluate(() => window.dispatchEvent(new Event("blur")));
  await q("entryApply").waitFor();
  assert.equal(await q("entryCount").textContent(), "1 NOTES");
  await click("entryRetry");
  await click("entryStop");
  assert.ok(await q("entryApply").isDisabled());
  for (let i = 0; i < 6; i++) {
    await click("entryRetry");
    await p.keyboard.press("Escape");
    await q("entryRetry").waitFor();
    assert.ok(await q("entry").isVisible());
  }
  await click("entryCancel");
  assert.deepEqual((await exported()).veryHard, updated.veryHard);
  await click("editorClose");
  await click("six");
  await click("settings");
  await p.locator("#bindings button").nth(1).click();
  await p.keyboard.press("a");
  await click("close");
  await click("openEditors");
  await click("chartEdit");
  await click("liveEntry");
  await running();
  assert.equal(await p.locator("#entryKeys button").count(), 6);
  await p.keyboard.press("Space");
  await p.keyboard.press("s");
  await p.keyboard.press("a");
  await p.keyboard.press("Escape");
  await q("entryApply").waitFor();
  assert.equal(await q("entryCount").textContent(), "1 NOTES");
  await click("entryCancel");
  console.log(
    "Live chart input, touch, quantize, undo and interrupted review PASS",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Local BPM suggestions, reversible tempo and note edits, waveform and zoom PASS",
  );
} finally {
  await browser.close();
}
