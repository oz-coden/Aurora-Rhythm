import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1100, height: 760 },
    acceptDownloads: true,
    reducedMotion: "reduce",
    hasTouch: true,
  });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.on("dialog", (d) => d.accept());
  p.setDefaultTimeout(60000);
  const q = (id) => p.locator("#" + id),
    click = (id) => q(id).click(),
    fill = (id, v) => q(id).fill(String(v));
  const ready = () => p.waitForSelector("#demo:enabled");
  const file = (name, data) => ({
    name,
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  });
  const download = async (id) => {
    const [f] = await Promise.all([p.waitForEvent("download"), click(id)]);
    return JSON.parse(fs.readFileSync(await f.path()));
  };
  const url = pathToFileURL(process.cwd() + "/dist/index.html").href;
  await p.context().setOffline(true);
  await p.goto(url);
  await ready();
  await click("openTrack");
  await click("fileTracksTab");
  await q("audioFile").setInputFiles("assets/Afterglow.mp3");
  await q("chartFile").setInputFiles(
    file("custom.arc", {
      formatVersion: 2,
      metadata: { title: "Glide", baseBpm: 120 },
      chartEndTime: 3000,
      notes: [{ type: "Tap", time: 200, lane: 0 }],
    }),
  );
  await q("rememberSong").check();
  await click("importTrack");
  await p.waitForSelector("#tracks", { state: "hidden" });
  await p.reload();
  await ready();
  await click("openTrack");
  await click("savedTracksTab");
  await p.locator("#library button").first().click();
  await p.waitForSelector("#tracks", { state: "hidden" });
  assert.equal(await q("title").innerText(), "Glide");
  console.log("Local library reopens audio and chart offline PASS");
  await click("openEditors");
  await click("chartEdit");
  await fill("when", 600);
  await q("lane").selectOption({ index: 1 });
  await q("kind").selectOption("Slide");
  await q("endLane").selectOption("3");
  await fill("hold", 600);
  await click("put");
  assert.equal(await p.locator("#glyphs button").count(), 2);
  await p.locator("#rangeTools summary").click();
  await fill("rangeFrom", 500);
  await fill("rangeTo", 1300);
  await click("copyRange");
  await click("mirrorRange");
  await fill("pasteAt", 1700);
  await click("pasteRange");
  assert.equal(await p.locator("#glyphs button").count(), 3);
  await click("pasteRange");
  assert.match(await q("editHint").innerText(), /重な/);
  await p.locator("#timingTools summary").click();
  await click("tempoHere");
  await fill("tempoAt", 1500);
  await fill("tempoBpm", 180);
  await fill("tempoSpeed", 1.5);
  await click("tempoPut");
  await click("tempoUndo");
  assert.equal(await q("tempoCount").innerText(), "1 点");
  await click("tempoRedo");
  await click("noteUndo");
  await click("noteRedo");
  const arc = await download("exportChart");
  assert.deepEqual(arc.timingPoints[1], {
    time: 1500,
    bpm: 180,
    speedMultiplier: 1.5,
  });
  assert.deepEqual(
    arc.notes.slice(1).map((n) => [n.type, n.time, n.lane, n.endLane]),
    [
      ["Slide", 600, 6, 4],
      ["Slide", 1800, 1, 3],
    ],
  );
  await p.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await q("editor").evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
  );
  await p.setViewportSize({ width: 1100, height: 760 });
  await click("editorClose");
  console.log(
    "Editor range, slide, independent timing history and export PASS",
  );
  await click("openTrack");
  await click("savedTracksTab");
  await click("keepSong");
  await p.waitForFunction(
    () => document.querySelectorAll("#library>div").length === 2,
  );
  await click("trackClose");
  await click("demo");
  await p.waitForSelector("body.playing");
  await ready();
  assert.equal(await q("score").innerText(), "1000000");
  await click("go");
  await p.waitForSelector("body.playing");
  await p.waitForTimeout(1750);
  await p.keyboard.press("KeyL");
  await ready();
  await p.waitForSelector("#replays:enabled");
  await click("progressOpen");
  await click("tabHistory");
  await p.waitForSelector("#ratingStats .ratingRow");
  await click("progressClose");
  console.log("Slide autoplay, personal level statistics PASS");
  await click("settings");
  await click("viewPrefsTab");
  await fill("speed", 9.75);
  await click("lineEdge");
  await q("lineWeight").selectOption("10");
  await click("soundPrefsTab");
  await fill("offset", 37);
  await q("offset").blur();
  await click("dataPrefsTab");
  const backup = await download("backupOut");
  assert.equal(backup.data.rows.length, 1);
  assert.equal(backup.data.settings.offset, 37);
  assert.equal(backup.data.controls.speed, 975);
  await q("backupFile").setInputFiles(
    file("broken.json", { ...backup, checksum: "bad" }),
  );
  await p.waitForFunction(() =>
    document.querySelector("#backupStatus").textContent.includes("破損"),
  );
  const other = await browser.newPage();
  other.setDefaultTimeout(60000);
  other.on("dialog", (d) => d.accept());
  await other.goto(url);
  await other.waitForSelector("#demo:enabled");
  await other.click("#settings");
  await other.click("#dataPrefsTab");
  await Promise.all([
    other.waitForEvent("load"),
    other.locator("#backupFile").setInputFiles(file("saved.json", backup)),
  ]);
  await other.waitForSelector("#demo:enabled");
  assert.equal(await other.locator("#offset").inputValue(), "37");
  assert.equal(await other.locator("#speed").inputValue(), "9.75");
  assert.equal(await other.locator("#lineGap").inputValue(), "6");
  assert.equal(await other.locator("#lineWeight").inputValue(), "10");
  await other.click("#openTrack");
  await other.click("#fileTracksTab");
  await other.locator("#audioFile").setInputFiles("assets/Afterglow.mp3");
  await other.locator("#chartFile").setInputFiles(file("restored.arc", arc));
  await other.click("#importTrack");
  await other.waitForSelector("#tracks", { state: "hidden" });
  await other.waitForSelector("#replays:enabled");
  assert.deepEqual(errors, []);
  console.log(
    "Backup integrity, settings and replay recovery on a clean profile PASS",
  );
} finally {
  await browser.close();
}
