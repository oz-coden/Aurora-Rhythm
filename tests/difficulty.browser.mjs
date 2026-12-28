import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1040, height: 735 },
    acceptDownloads: true,
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  const q = (id) => page.locator("#" + id);
  const click = (id) => q(id).click();
  const text = (id) => q(id).textContent();
  const visible = (selector) =>
    page.waitForSelector(selector, { timeout: 90000 });
  const finished = () => visible("#demo:enabled");
  const fit = async (id) =>
    assert.ok(
      await q(id).evaluate(
        (e) =>
          e.scrollWidth <= e.clientWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      id + " fits",
    );
  const demo = async (combo) => {
    await click("demo");
    await visible("body.playing");
    await finished();
    assert.equal(await text("score"), "1000000");
    assert.equal(await text("combo"), String(combo));
    assert.ok(await q("replays").isDisabled());
    console.log("VERY HARD perfect demo", combo);
  };
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(process.cwd() + "/dist/index.html").href);
  await finished();
  assert.equal(await text("levelNumber"), "推定 Lv. 6");
  await click("veryHard");
  assert.equal(await text("length"), "114 NOTES");
  await demo(119);
  await click("openTrack");
  assert.equal(await text("sampleLevel"), "推定 Lv. 11");
  assert.equal(await text("nightLevel"), "推定 Lv. 15");
  await click("night");
  await page.waitForSelector("#tracks", { state: "hidden" });
  assert.equal(await text("length"), "180 NOTES");
  await demo(189);
  await click("openRating");
  assert.equal(await text("reportLevel"), "15");
  assert.equal(await text("peakRange"), "00:24.792 – 00:26.792");
  assert.equal(await text("peakCount"), "20 ノーツ");
  assert.ok((await page.locator("#density i.peak").count()) > 0);
  await click("practicePeak");
  await visible("body.playing");
  await finished();
  assert.ok(await q("replays").isDisabled());
  assert.match(await text("hint"), /区間練習/);
  console.log("Practice does not save a take");
  await page.setViewportSize({ width: 375, height: 800 });
  await fit("veryHard");
  await click("openRating");
  await fit("analysis");
  await click("closeRating");
  await click("openEditors");
  await click("chartEdit");
  await fit("editor");
  await click("editRating");
  assert.equal(await q("seek").inputValue(), "23792");
  await click("editorClose");
  await click("openTrack");
  await click("fileTracksTab");
  await fit("tracks");
  await page.setViewportSize({ width: 1060, height: 755 });
  await q("chartFile").setInputFiles({
    name: "variants.arc",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        formatVersion: 2,
        metadata: { title: "Variants", baseBpm: 120 },
        notes: [{ type: "Tap", lane: 0, time: 500 }],
        chartEndTime: 3000,
      }),
    ),
  });
  await click("importTrack");
  await page.waitForSelector("#tracks", { state: "hidden" });
  assert.ok(await q("veryHard").isDisabled());
  assert.equal(await q("full").getAttribute("aria-pressed"), "true");
  await click("openEditors");
  await click("chartEdit");
  await click("newVeryHard");
  assert.match(await text("editMode"), /VERY HARD/);
  await q("when").fill("1000");
  await q("lane").selectOption({ label: "S" });
  await click("put");
  await click("noteUndo");
  assert.match(await text("editorHeading"), /1 notes/);
  await click("noteRedo");
  assert.match(await text("editorHeading"), /2 notes/);
  await visible("#editor .draftState:text('自動保存済み')");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    click("exportChart"),
  ]);
  const chart = JSON.parse(readFileSync(await download.path(), "utf8"));
  assert.equal(chart.notes.length, 1);
  assert.equal(chart.veryHard.notes.length, 2);
  await click("editorClose");
  await click("full");
  assert.equal(await text("length"), "1 NOTES");
  await click("openTrack");
  await click("draftTracksTab");
  await page.locator("[data-level=veryHard]").click();
  await page
    .locator("#drafts button")
    .filter({ hasText: "Variants" })
    .first()
    .click();
  await page.waitForSelector("#tracks", { state: "hidden" });
  assert.equal(await text("length"), "2 NOTES");
  assert.equal(await q("veryHard").getAttribute("aria-pressed"), "true");
  await click("openEditors");
  await click("edit");
  await q("strength").evaluate((e) => {
    e.value = "29";
    e.dispatchEvent(new Event("input"));
    e.dispatchEvent(new Event("change"));
  });
  await click("live");
  await click("full");
  await click("openEditors");
  await click("edit");
  assert.equal(await q("strength").inputValue(), "72");
  await click("live");
  await click("veryHard");
  await click("openEditors");
  await click("edit");
  assert.equal(await q("strength").inputValue(), "29");
  assert.deepEqual(errors, []);
  console.log(
    "Mobile view, single layout chart, independent editor, export and draft restoration PASS",
  );
} finally {
  await browser.close();
}
