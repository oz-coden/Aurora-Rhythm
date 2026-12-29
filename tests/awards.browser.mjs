import { chromium } from "playwright";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
  args: ["--enable-unsafe-swiftshader"],
});
const url = pathToFileURL(process.cwd() + "/dist/index.html").href;
const errors = [];
const profile = async () => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
    acceptDownloads: true,
  });
  page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.context().setOffline(true);
  await page.goto(url);
  await page.waitForSelector("#awards:enabled");
  return page;
};
const file = (name, data) => ({
  name,
  mimeType: "application/json",
  buffer: Buffer.from(JSON.stringify(data)),
});
const wait = (p, id, text) =>
  p.waitForFunction(
    ([id, text]) => document.getElementById(id).textContent.includes(text),
    [id, text],
  );
try {
  const p = await profile();
  const click = (id) => p.locator("#" + id).click();
  await click("awards");
  await wait(p, "awardTotal", "0 / 35");
  assert.equal(await p.locator("#awardList details").count(), 5);
  assert.equal(await p.locator("#awardList li").count(), 35);
  assert.equal(
    await p.locator("#awardList li b").filter({ hasText: "？？？" }).count(),
    4,
  );
  assert.doesNotMatch(await p.textContent("#awardList"), /あと一歩|MISS が1つ/);
  await p.keyboard.press("Escape");
  await click("openTrack");
  await click("fileTracksTab");
  await p.locator("#chartFile").setInputFiles(
    file("one.arc", {
      formatVersion: 2,
      metadata: { title: "One note", baseBpm: 120 },
      chartEndTime: 1800,
      notes: [{ time: 800, type: "Tap", lane: 2 }],
    }),
  );
  await click("importTrack");
  await p.waitForSelector("#tracks", { state: "hidden" });
  for (let n = 0; n < 2; n++) {
    await click("go");
    await p.waitForSelector("body.playing");
    assert(await p.locator("#awards").isDisabled());
    assert(await p.locator("#awardNotice").isHidden());
    await p.waitForSelector("#showResults");
    await wait(p, "awardCount", "2 / 35");
    await click("showResults");
    if (!n) await wait(p, "resultAwards", "初めての演奏、あと一歩");
    else assert.equal(await p.textContent("#resultAwards"), "");
    await click("resultClose");
  }
  await click("progressOpen");
  await click("tabMedals");
  await click("progressAwards");
  await wait(p, "awardTotal", "2 / 35");
  assert.equal(await p.locator("#awardList li.won").count(), 2);
  await click("awardClose");
  await click("progressClose");
  await p.evaluate(() => {
    localStorage.setItem("aurora.award.watch", "1");
    localStorage.setItem("aurora.created." + "a".repeat(64), "1");
  });
  await click("settings");
  await click("viewPrefsTab");
  await p.locator("#awardAlerts").uncheck();
  await click("dataPrefsTab");
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    click("backupOut"),
  ]);
  const copy = JSON.parse(readFileSync(await download.path(), "utf8"));
  assert.deepEqual(copy.data.awards.unlocked, ["first", "near", "watch"]);
  assert.deepEqual(copy.data.awards.created, ["a".repeat(64)]);
  await p.close();
  const other = await profile();
  await other.evaluate(() => localStorage.setItem("aurora.award.create", "1"));
  const restore = async (data) => {
    await other.click("#settings");
    await other.click("#dataPrefsTab");
    const checksum = createHash("sha256")
      .update(JSON.stringify(data))
      .digest("hex");
    await Promise.all([
      other.waitForEvent("load"),
      other
        .locator("#backupFile")
        .setInputFiles(file("restore.json", { data, checksum })),
    ]);
    await other.waitForSelector("#awards:enabled");
  };
  const old = structuredClone(copy.data);
  delete old.awards;
  delete old.settings.awardAlerts;
  await restore(old);
  await wait(other, "awardCount", "2 / 35");
  await restore(copy.data);
  await wait(other, "awardCount", "4 / 35");
  assert.equal(await other.locator("#awardAlerts").isChecked(), false);
  assert.equal(
    await other.evaluate(() =>
      localStorage.getItem("aurora.created." + "a".repeat(64)),
    ),
    "1",
  );
  await other.click("#awards");
  await wait(other, "awardTotal", "4 / 35");
  assert.equal(await other.locator("#awardList li.won").count(), 4);
  assert(await other.locator("#awardNotice").isHidden());
  assert.deepEqual(errors, []);
  console.log(
    "Unified awards, hidden names, result notifications, offline legacy restore and merge PASS",
  );
} finally {
  await browser.close();
}
