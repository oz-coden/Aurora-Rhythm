import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
    acceptDownloads: true,
  });
  const errors = [],
    prompts = [];
  let accept = false;
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", async (d) => {
    prompts.push(d.message());
    await (accept ? d.accept() : d.dismiss());
  });
  await p.context().setOffline(true);
  const q = (id) => p.locator("#" + id),
    click = (id) => q(id).click();
  const ready = () => p.waitForSelector("#openTrack:enabled");
  const open = async () => {
    await click("openTrack");
    await p.locator("#tracks[open]").waitFor();
    await click("fileTracksTab");
  };
  const src = readFileSync("assets/Afterglow.mp3");
  const file = (name) => ({ name, mimeType: "audio/mpeg", buffer: src });
  const arc = (obj) => ({
    name: "chart.arc",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(obj)),
  });
  const exportFile = async (id) => {
    const [file] = await Promise.all([p.waitForEvent("download"), click(id)]);
    return JSON.parse(readFileSync(await file.path(), "utf8"));
  };
  await p.goto(pathToFileURL(process.cwd() + "/dist/index.html").href);
  await ready();
  await open();
  await q("audioFile").setInputFiles(file("private demo.mp3"));
  await q("chartFile").setInputFiles(
    arc({
      formatVersion: 2,
      metadata: {
        title: "local",
        artist: "artist",
        author: "mapper",
        chartVersion: "3",
        baseBpm: 120,
        targetAudio: "private demo.mp3",
        private: "secret",
      },
      chartEndTime: 1800,
      notes: [{ time: 300, type: "Tap", lane: 1, custom: "secret" }],
      veryHard: { notes: [{ time: 500, type: "Tap", lane: 3 }] },
    }),
  );
  await click("importTrack");
  await click("settings");
  await click("soundPrefsTab");
  await q("songOffset").fill("-210");
  await q("songOffset").press("Tab");
  await click("later");
  assert.equal(await q("songOffset").inputValue(), "-200");
  assert.equal(await q("offset").inputValue(), "0");
  await click("close");
  await click("openEditors");
  await click("chartEdit");
  await click("shareChart");
  assert.ok(
    await q("shareDialog").evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
  );
  await q("shareTitle").fill("Published");
  const out = await exportFile("downloadShare");
  assert.equal(out.metadata.title, "Published");
  assert.equal(
    out.metadata.audioSha256,
    createHash("sha256").update(src).digest("hex"),
  );
  assert.ok(Math.abs(out.metadata.audioDurationMs - 26000) < 100);
  assert.equal(out.veryHard.notes[0].lane, 3);
  assert.doesNotMatch(JSON.stringify(out), /private|secret|\.mp3|songOffset/);
  await click("shareChart");
  await q("shareHash").uncheck();
  const minimal = await exportFile("downloadShare");
  assert.equal(minimal.metadata.audioSha256, undefined);
  const local = await exportFile("exportChart");
  assert.equal(local.metadata.targetAudio, "private demo.mp3");
  assert.equal(local.metadata.title, "local");
  await click("editorClose");
  await p.reload();
  await ready();
  await open();
  await q("audioFile").setInputFiles(file("renamed.mp3"));
  await q("chartFile").setInputFiles(arc(out));
  await click("importTrack");
  await q("tracks").waitFor({ state: "hidden" });
  assert.equal(prompts.length, 0);
  await click("settings");
  await click("soundPrefsTab");
  assert.match(await q("audioSummary").innerText(), /一致/);
  assert.equal(await q("songOffset").inputValue(), "-200");
  await click("close");
  await click("demo");
  await p.waitForSelector("body.playing");
  await ready();
  assert.equal(await q("score").innerText(), "1000000");
  await open();
  await q("audioFile").setInputFiles("assets/NightCurrent.mp3");
  await q("chartFile").setInputFiles(
    arc({ ...out, metadata: { ...out.metadata, title: "Different" } }),
  );
  await q("rememberSong").check();
  await click("importTrack");
  await p.waitForSelector("#tracks[open] #importTrack:enabled");
  assert.equal(prompts.length, 1);
  assert.match(prompts[0], /ハッシュが異なり/);
  assert.equal(await q("title").innerText(), "Published");
  await click("trackClose");
  await open();
  await p.waitForFunction(() =>
    document.querySelector("#library").textContent.includes("保存した曲"),
  );
  assert.equal(await p.locator("#library button").count(), 0);
  accept = true;
  await q("audioFile").setInputFiles("assets/NightCurrent.mp3");
  await q("chartFile").setInputFiles(arc(out));
  await click("importTrack");
  await q("tracks").waitFor({ state: "hidden" });
  assert.equal(prompts.length, 2);
  await click("settings");
  await click("soundPrefsTab");
  assert.equal(await q("songOffset").inputValue(), "0");
  await click("later");
  assert.equal(await q("songOffset").inputValue(), "10");
  await click("resetSongOffset");
  assert.equal(await q("songOffset").inputValue(), "0");
  await click("close");
  assert.deepEqual(errors, []);
  console.log(
    "Private fields, audio identity, mismatch cancellation, per-file sync and autoplay PASS",
  );
} finally {
  await browser.close();
}
