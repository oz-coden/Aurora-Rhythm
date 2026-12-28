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
    acceptDownloads: true,
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(30000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.context().setOffline(true);
  const url = pathToFileURL(process.cwd() + "/dist/index.html").href;
  const q = (id) => p.locator("#" + id);
  const click = (id) => q(id).click();
  const ready = () => p.waitForSelector("#openTrack:enabled");
  const open = async () => {
    await click("openTrack");
    await p.locator("#tracks[open]").waitFor();
  };
  const importTrack = async () => {
    await q("rememberSong").check();
    await click("importTrack");
    await q("tracks").waitFor({ state: "hidden" });
  };
  const tap = (lane) => [{ type: "Tap", time: 400, lane }];
  const chart = (title, base) =>
    q("chartFile").setInputFiles({
      name: "test.arc",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          formatVersion: 2,
          metadata: { title, baseBpm: 120, targetAudio: "personal.mp3" },
          chartEndTime: 3500,
          notes: tap(base),
          veryHard: { notes: tap(1 - base) },
        }),
      ),
    });
  const counts = () =>
    p.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open("aurora.rhythm");
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result,
              tx = db.transaction(["charts", "audio", "drafts"]);
            const charts = tx.objectStore("charts").getAll(),
              audio = tx.objectStore("audio").count(),
              drafts = tx.objectStore("drafts").count();
            tx.oncomplete = () => {
              db.close();
              resolve([
                charts.result.length,
                audio.result,
                charts.result.some((row) => "file" in row),
                drafts.result,
              ]);
            };
            tx.onabort = () => reject(tx.error);
          };
        }),
    );
  await p.goto(url);
  await ready();
  await open();
  await click("fileTracksTab");
  await p.locator("#levelChoices [data-level=veryHard]").click();
  await q("audioFile").setInputFiles("assets/Afterglow.mp3");
  await chart("Base Aurora", 0);
  await importTrack();
  assert.equal(await q("veryHard").getAttribute("aria-pressed"), "true");
  assert.ok(await q("solo").isEnabled());
  assert.ok(await q("edit").isDisabled());
  await click("solo");
  assert.equal(await q("solo").getAttribute("aria-pressed"), "true");
  await click("six");
  assert.equal(await q("normal").getAttribute("aria-pressed"), "true");
  await click("six");
  await click("veryHard");
  await click("openEditors");
  await click("chartEdit");
  await click("openChartInfo");
  assert.ok(
    await q("chartInfo").evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
  );
  await q("info-title").fill("   ");
  await p.click("#infoForm button");
  assert.match(await q("infoStatus").innerText(), /曲名/);
  for (const [name, value] of Object.entries({
    title: "Moon",
    artist: "Band",
    author: "Creator",
    chartVersion: "1.1",
    targetAudio: "",
  }))
    await q("info-" + name).fill(value);
  await p.click("#infoForm button");
  await p.waitForSelector("#editor .draftState:text('自動保存済み')");
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    click("exportChart"),
  ]);
  const out = JSON.parse(readFileSync(await download.path(), "utf8"));
  assert.deepEqual(out.metadata, {
    title: "Moon",
    artist: "Band",
    author: "Creator",
    chartVersion: "1.1",
    baseBpm: 120,
  });
  assert.equal(out.notes[0].lane, 0);
  assert.equal(out.veryHard.notes[0].lane, 1);
  await click("editorClose");
  await open();
  await click("savedTracksTab");
  await click("keepSong");
  await p.waitForFunction(
    () => document.querySelectorAll("#library>div").length === 2,
  );
  assert.deepEqual(await counts(), [2, 1, false, 1]);
  await q("libraryQuery").fill("ＭＯＯＮ creator");
  assert.equal(await p.locator("#library>div").count(), 1);
  await p.click("#library .favorite");
  await p.waitForSelector('#library .favorite[aria-pressed="true"]');
  await q("libraryQuery").fill("");
  await q("librarySort").selectOption("oldest");
  assert.match(
    await p.locator("#library button").first().innerText(),
    /Base Aurora/,
  );
  await q("librarySort").selectOption("title");
  assert.equal(await p.locator("#library>div").count(), 2);
  await p.reload();
  await ready();
  await open();
  await click("fileTracksTab");
  await q("librarySource").waitFor();
  assert.equal(await q("librarySource").locator("option").count(), 2);
  await q("librarySource").selectOption({ index: 1 });
  await p.locator("#levelChoices [data-level=veryHard]").click();
  await chart("Advanced Aurora", 1);
  await importTrack();
  assert.ok(await q("solo").isDisabled());
  assert.ok(await q("edit").isEnabled());
  assert.deepEqual(await counts(), [3, 1, false, 1]);
  await p.reload();
  await ready();
  await open();
  await click("savedTracksTab");
  await click("libraryStars");
  assert.equal(await p.locator("#library>div").count(), 1);
  assert.match(await p.locator("#library button").first().innerText(), /Moon/);
  await click("libraryStars");
  const remove = async (name, n) => {
    await p
      .getByRole("button", {
        name: name + " をライブラリから削除",
        exact: true,
      })
      .click();
    await p.waitForFunction(
      (n) => document.querySelectorAll("#library>div").length === n,
      n,
    );
  };
  await remove("Base Aurora", 2);
  await remove("Advanced Aurora", 1);
  assert.deepEqual(await counts(), [1, 1, false, 1]);
  await p.locator("#library button").first().click();
  await q("tracks").waitFor({ state: "hidden" });
  assert.equal(await q("title").innerText(), "Moon");
  await click("demo");
  await p.waitForSelector("body.playing");
  await ready();
  assert.equal(await q("score").innerText(), "1000000");
  await open();
  await click("savedTracksTab");
  await remove("Moon · Creator · 1.1", 0);
  assert.deepEqual(await counts(), [0, 0, false, 1]);
  assert.equal(
    await p.evaluate(async () => {
      const db = await new Promise((resolve) => {
        const req = indexedDB.open("aurora.rhythm");
        req.onsuccess = () => resolve(req.result);
      });
      const req = db.transaction("favorites").objectStore("favorites").count();
      db.close();
      return new Promise((resolve) => {
        req.onsuccess = () => resolve(req.result);
      });
    }),
    0,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Independent EASY selection, chart credits, audio reuse and last-reference cleanup PASS",
  );
} finally {
  await browser.close();
}
