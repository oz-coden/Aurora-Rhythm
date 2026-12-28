import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1140, height: 800 },
    acceptDownloads: true,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    console.log(String(e));
    errors.push(e.message);
  });
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  const q = (sel) => page.locator(sel);
  const check = async (sel, txt) => {
    assert.equal(await q(sel).textContent(), txt);
  };
  const click = async (id) => q("#" + id).click();
  const setFile = (name, text) =>
    q("#chartFile").setInputFiles({
      name,
      mimeType: "application/json",
      buffer: Buffer.from(text),
    });
  const exported = async () => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      click("exportChart"),
    ]);
    return JSON.parse(fs.readFileSync(await file.path()));
  };
  const playable = () =>
    page.waitForSelector("#demo:enabled", { timeout: 50000 });
  const started = () => page.waitForSelector("body.playing");
  const grid = () => q("#glyphs button").count();
  await page.goto(pathToFileURL(process.cwd() + "/dist/index.html").href);
  await playable();
  await click("openTrack");
  await click("fileTracksTab");
  await q("#audioFile").setInputFiles({
    name: "bad.mp3",
    mimeType: "audio/mpeg",
    buffer: Buffer.from("invalid"),
  });
  await click("importTrack");
  await page.waitForFunction(() =>
    document.getElementById("openHint").textContent.includes("読み込めません"),
  );
  await check("#title", "Afterglow");
  await q("#audioFile").setInputFiles({
    name: "練習.mp3",
    mimeType: "audio/mpeg",
    buffer: fs.readFileSync("assets/Afterglow.mp3"),
  });
  await q("#bpm").fill("150");
  await click("importTrack");
  await page.waitForSelector("#editor[open]");
  await check("#title", "練習");
  await check("#tempo", "150 BPM");
  assert.equal(await grid(), 0);
  await q("#grid").click({ position: { x: 160, y: 12 } });
  assert.equal(await grid(), 1);
  assert.equal((await exported()).auroraCues.length, 1);
  await q("#when").fill("500");
  await click("put");
  await click("newNote");
  await q("#when").fill("1000");
  await q("#lane").selectOption("D");
  await q("#kind").selectOption("Long");
  await q("#hold").fill("750");
  await q("#width").fill("2");
  await q("#release").check();
  await click("put");
  assert.equal(await grid(), 2);
  await click("remove");
  assert.equal(await grid(), 1);
  await click("noteUndo");
  assert.equal(await grid(), 2);
  await click("noteRedo");
  assert.equal(await grid(), 1);
  await click("noteUndo");
  const saved = await exported();
  assert.equal(saved.notes[1].duration, 750);
  assert.equal(saved.notes[1].width, 2);
  assert.equal(saved.notes[1].requireRelease, true);
  assert.equal(saved.auroraCues[0].time, 500);
  console.log(
    "Local MP3, new score, grid, edit, hold, delete, undo/redo, export PASS",
  );
  await click("listen");
  await page.waitForSelector("#playhead:not([hidden])");
  await click("listen");
  await click("try");
  await started();
  await page.keyboard.press("Escape");
  await page.waitForSelector("#editor[open]");
  await click("editorClose");
  await click("openTrack");
  await click("fileTracksTab");
  await setFile("saved.arc", JSON.stringify(saved));
  await click("importTrack");
  await playable();
  await check("#length", "2 NOTES");
  await check("#got", "0 / 1");
  await click("openTrack");
  await click("fileTracksTab");
  await q("#chartFile").setInputFiles("tests/fixtures/lights.arc");
  await click("importTrack");
  await page.waitForFunction(
    () => document.getElementById("title").textContent === "Light Test",
  );
  await check("#length", "5 NOTES");
  await click("demo");
  await started();
  await playable();
  await check("#score", "1000000");
  await check("#combo", "6");
  await check("#got", "2 / 2");
  console.log("Audition, practice, round trip, v2 chart PASS");
  const notes = Array.from({ length: 32 }, (_, i) => ({
    type: "Tap",
    lane: 1 + (i % 6),
    time: 50 * i,
  }));
  notes.push({ time: 2000, lane: 1, type: "Tap" });
  const data = {
    formatVersion: 2,
    metadata: { title: "A<test>", baseBpm: 120 },
    notes,
    chartEndTime: 2000,
  };
  await click("openTrack");
  await click("fileTracksTab");
  await setFile("tail.arc", JSON.stringify(data));
  await click("importTrack");
  await page.waitForFunction(
    () => document.getElementById("title").textContent === "A<test>",
  );
  assert.equal(await q("#solo").isDisabled(), true);
  assert.equal(await q("#edit").isDisabled(), true);
  await click("demo");
  await started();
  await playable();
  await check("#score", "1000000");
  await check("#combo", "33");
  await click("openTrack");
  await click("resetSample");
  await check("#title", "Afterglow");
  await click("openEditors");
  await click("chartEdit");
  const before = await grid();
  await q("#when").fill("50");
  for (const [action, count] of [
    ["put", before + 1],
    ["noteUndo", before],
    ["noteRedo", before + 1],
  ]) {
    await click("listen");
    await page.waitForFunction(
      () => parseFloat(document.querySelector("#playhead").style.left) > 0.1,
    );
    await click(action);
    await check("#listen", "試聴");
    assert.ok(await q("#playhead").isHidden());
    assert.equal(await grid(), count);
  }
  await click("editorClose");
  await click("openEditors");
  await click("skyEdit");
  await q("#skyTime").fill("123");
  await click("skyPut");
  await click("skyClose");
  await click("veryHard");
  await click("full");
  await click("openEditors");
  await click("chartEdit");
  await click("noteUndo");
  assert.equal(await grid(), before);
  assert.ok((await exported()).background.some((p) => p.time === 123));
  await click("editorClose");
  await click("openEditors");
  await click("skyEdit");
  await click("skyUndo");
  await click("skyClose");
  await click("openEditors");
  await click("chartEdit");
  await click("noteRedo");
  assert.equal(await grid(), before + 1);
  assert.ok(!(await exported()).background?.some((p) => p.time === 123));
  await click("editorClose");
  console.log("Audition cancellation and cross-editor histories PASS");

  await click("openTrack");
  await click("fileTracksTab");
  await setFile(
    "trial.arc",
    JSON.stringify({
      formatVersion: 2,
      metadata: { title: "Boundary", baseBpm: 120 },
      chartEndTime: 6000,
      notes: [
        { time: 3500, type: "Long", duration: 2000, lane: 1 },
        { time: 5000, type: "Tap", lane: 0 },
      ],
    }),
  );
  await click("importTrack");
  await page.waitForFunction(
    () => document.querySelector("#title").textContent === "Boundary",
  );
  await click("openEditors");
  await click("chartEdit");
  await check("#rangeLabel", "0.000 – 4.000 s");
  await click("try");
  await started();
  await page.waitForFunction(
    () => document.querySelector("#got").textContent === "0 / 0",
  );
  await page.waitForSelector("#editor[open]");
  console.log("Extended trial excludes unrelated taps PASS");
  await click("editorClose");
  await page.setViewportSize({ width: 390, height: 844 });
  await click("openEditors");
  await click("chartEdit");
  assert.ok(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.getElementById("editor").scrollWidth <=
          document.getElementById("editor").clientWidth + 1,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Dense passage, last millisecond, no Aurora, reset, mobile fit, offline PASS",
  );
} finally {
  await browser.close();
}
