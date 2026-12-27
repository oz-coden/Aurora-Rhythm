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
  await setFile("saved.arc", JSON.stringify(saved));
  await click("importTrack");
  await playable();
  await check("#length", "2 NOTES");
  await check("#got", "0 / 1");
  await click("openTrack");
  await q("#chartFile").setInputFiles("legacy/unity/test_chart.arc");
  await click("importTrack");
  await page.waitForFunction(
    () => document.getElementById("title").textContent === "Test Dummy Chart",
  );
  await check("#length", "5 NOTES");
  await click("demo");
  await started();
  await playable();
  await check("#score", "1000000");
  await check("#combo", "6");
  await check("#got", "2 / 2");
  console.log("Audition, practice, round trip, Unity chart PASS");
  const notes = Array.from({ length: 32 }, (_, i) => ({
    type: "Tap",
    lane: 1 + (i % 6),
    time: 50 * i,
  }));
  notes.push({ time: 2000, lane: 1, type: "Tap" });
  const data = {
    metadata: { title: "A<test>", baseBpm: 120 },
    notes,
    chartEndTime: 2000,
  };
  await click("openTrack");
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
  await page.setViewportSize({ width: 390, height: 844 });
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
