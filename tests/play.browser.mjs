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
    viewport: { width: 1040, height: 735 },
    acceptDownloads: true,
  });
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(String(e));
    errors.push(e.message);
  });
  p.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  const q = (id) => p.locator("#" + id);
  const click = (id) => q(id).click();
  const text = (id) => q(id).textContent();
  const fill = (id, v) => q(id).fill(String(v));
  const until = (id, str) =>
    p.waitForFunction(
      ([id, str]) => document.getElementById(id).textContent.includes(str),
      [id, str],
    );
  const playable = () => p.waitForSelector("#go:enabled");
  const playing = () => p.waitForSelector("body.playing");
  const finished = () => p.waitForSelector("#demo:enabled", { timeout: 50000 });
  const chartInput = (c) =>
    q("chartFile").setInputFiles({
      name: "drill.arc",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(c)),
    });
  const checkFit = async (id) =>
    assert.ok(
      await q(id).evaluate(
        (e) =>
          e.scrollWidth <= e.clientWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      id + " fit",
    );
  await p.addInitScript(() => {
    const orig = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.duration < 0.1) return orig.apply(this, args);
      window.source = { clock: this.context, anchor: args[0] };
      return orig.apply(this, args);
    };
    // Inject hardware timestamps in the same monotonic domain as the audio output.
    window.stroke = (at, target, code = "Space") => {
      const { clock, anchor } = window.source;
      const stamp = clock.getOutputTimestamp();
      const ms =
        stamp.performanceTime + 1000 * (anchor - stamp.contextTime) + at;
      for (const [type, t] of [
        ["keydown", ms],
        ["keyup", ms + 50],
      ]) {
        const e = new KeyboardEvent(type, {
          code,
          cancelable: true,
          bubbles: true,
        });
        Object.defineProperty(e, "timeStamp", { value: t });
        document.querySelector(target).dispatchEvent(e);
      }
    };
  });
  await p.goto(pathToFileURL(process.cwd() + "/dist/index.html").href);
  await playable();
  await click("settings");
  await click("playPrefsTab");
  assert.equal(await q("quickFinish").isChecked(), false);
  await q("quickFinish").check();
  await click("soundPrefsTab");
  await click("calibrate");
  await p.waitForSelector("#tap:enabled");
  await p.waitForFunction(() => document.getElementById("calCount").value >= 2);
  await p.evaluate(() => {
    for (let i = 2; i < 12; i++) {
      window.stroke(400 + 500 * i + 65, "#tap");
      window.stroke(400 + 500 * i + 150, "#tap");
    }
  });
  await p.waitForSelector("#useOffset:visible");
  await click("useOffset");
  assert.ok(Math.abs(Number(await q("offset").inputValue()) - 65) < 12);
  await fill("offset", 112);
  await click("viewPrefsTab");
  await q("calm").check();
  await click("close");
  await q("volume").evaluate((e) => {
    e.value = "38";
    e.dispatchEvent(new Event("input"));
  });
  await p.locator("label.toggle").click();
  await p.reload();
  await playable();
  assert.equal(await q("offset").inputValue(), "112");
  assert.equal(await q("volume").inputValue(), "38");
  assert.equal(await q("effects").isChecked(), false);
  assert.equal(await q("calm").isChecked(), true);
  assert.equal(await q("quickFinish").isChecked(), true);
  await click("settings");
  await click("playPrefsTab");
  await q("quickFinish").uncheck();
  await click("close");
  console.log("Tap calibration, double-hit rejection, settings reload PASS");
  await click("openTrack");
  await p.locator('[data-level="normal"]').click();
  await click("night");
  await until("title", "Night Current");
  assert.equal(await text("length"), "52 NOTES");
  await click("solo");
  assert.equal(await text("length"), "11 NOTES");
  await click("full");
  assert.equal(await text("length"), "83 NOTES");
  await click("openTrack");
  await click("fileTracksTab");
  const chart = {
    formatVersion: 2,
    metadata: { title: "Drill", baseBpm: 144 },
    notes: [{ time: 500, lane: 0, type: "Tap" }],
    chartEndTime: 3000,
  };
  await chartInput(chart);
  await click("importTrack");
  await until("title", "Drill");
  // Deliver just after the first displayed miss, without a round trip to
  // the Playwright host that can consume the rest of this short song.
  await p.evaluate(() => {
    const watcher = new MutationObserver(() => {
      if (!document.querySelector("#stones .miss")) return;
      watcher.disconnect();
      window.stroke(500 + 112, ".simpludify");
    });
    watcher.observe(document.getElementById("stones"), {
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  });
  await click("go");
  await playing();
  await finished();
  await p.waitForSelector("#replays:enabled");
  assert.equal(await text("best"), "1,000,000");
  assert.equal(await text("score"), "1000000");
  await click("solo");
  assert.equal(await text("best"), "—");
  await click("full");
  await until("best", "1,000,000");
  await click("go");
  await playing();
  // Desktop and non-fullscreen play use the same touch targets.
  assert.ok(
    await p.evaluate(() => {
      const board = document.querySelector("#board").getBoundingClientRect();
      const buttons = [...document.querySelectorAll("#keycaps button")];
      return buttons.every((b, i) => {
        const x = board.x + ((i + 0.5) * board.width) / buttons.length;
        const at = (h) => document.elementFromPoint(x, board.bottom - board.height * h);
        return at(0.3) === b && at(0.36) !== b;
      });
    }),
  );
  await finished();
  assert.equal(await text("score"), "0000000");
  assert.equal(await text("best"), "1,000,000");
  await click("settings");
  await click("soundPrefsTab");
  await fill("offset", -140);
  await click("close");
  await click("replays");
  assert.match(await text("lastInfo"), /^0 pts/);
  await click("bestPlay");
  await playing();
  await finished();
  assert.equal(await text("score"), "1000000");
  assert.equal(await text("scoreHeading"), "REPLAY RESULT");
  await click("replays");
  await q("cinema").check();
  await click("lastPlay");
  await p.waitForSelector("body.cinema #exitCinema:visible");
  assert.equal(await q("board").isVisible(), false);
  await p.keyboard.press("Space");
  await finished();
  assert.equal(await text("score"), "0000000");
  assert.equal(await q("board").isVisible(), true);
  console.log(
    "Second track, arrangements, latest vs best and offset-independent replay PASS",
  );

  await click("openEditors");
  await click("skyEdit");
  await fill("skyTime", 120);
  await fill("skyFade", 300);
  await q("skyShape").selectOption("rain");
  await fill("skyPower", 45);
  await click("skyPut");
  assert.equal(await p.locator("#skyPoints button").count(), 2);
  await fill("skyTime", 250);
  await click("skyPut");
  await click("skyDelete");
  await click("skyUndo");
  await click("skyFollow");
  await click("skyUndo");
  await click("skyRedo");
  await click("skyUndo");
  await until("skyMode", "独立");
  await p.waitForSelector("#backdrop .draftState:text('自動保存済み')");
  await click("skyListen");
  await until("skyListen", "停止");
  await until("skyListen", "ここから試聴");
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    click("skyExport"),
  ]);
  const arc = JSON.parse(fs.readFileSync(await download.path()));
  assert.deepEqual(arc.background[0], {
    time: 250,
    color: "#63e9cf",
    fade: 300,
    shape: "rain",
    strength: 45,
  });
  await click("skyClose");
  await p.reload();
  await playable();
  await click("openTrack");
  await click("draftTracksTab");
  await p.locator("#drafts button").first().click();
  await until("title", "Drill");
  await until("best", "1,000,000");
  await click("openEditors");
  await click("skyEdit");
  assert.equal(await p.locator("#skyPoints button").count(), 2);
  await p.locator("#skyPoints button").first().click();
  assert.equal(await q("skyPower").inputValue(), "45");
  await p.setViewportSize({ width: 390, height: 844 });
  await checkFit("backdrop");
  await click("skyClose");
  await click("openTrack");
  await click("fileTracksTab");
  await checkFit("tracks");
  console.log(
    "Background editing, undo, preview, .arc, draft restore and replay across reload PASS",
  );

  await q("audioFile").setInputFiles("assets/Afterglow.mp3");
  await chartInput({
    ...chart,
    metadata: { title: "Local test", baseBpm: 120 },
    notes: [{ time: 500, lane: 1, type: "Tap" }],
  });
  await click("importTrack");
  await until("title", "Local test");
  await click("openEditors");
  await click("skyEdit");
  await fill("skyTime", 0);
  await click("skyPut");
  await p.waitForSelector("#backdrop .draftState:text('自動保存済み')");
  await click("skyClose");
  await click("openTrack");
  await click("resetSample");
  await until("title", "Afterglow");
  await click("openTrack");
  await click("draftTracksTab");
  const draft = p.locator("#drafts button").filter({ hasText: "Local test" });
  await q("draftAudio").setInputFiles("assets/NightCurrent.mp3");
  await draft.click();
  await until("openHint", "音源が異なります");
  await q("draftAudio").setInputFiles("assets/Afterglow.mp3");
  await draft.click();
  await until("title", "Local test");
  await click("openEditors");
  await click("skyEdit");
  assert.equal(await p.locator("#skyPoints button").count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "Independent background without Space, audio identity and offline import PASS",
  );
  await p.addInitScript(() => {
    for (const key of ["localStorage", "indexedDB"])
      Object.defineProperty(window, key, {
        configurable: true,
        get() {
          throw new DOMException("blocked", "SecurityError");
        },
      });
  });
  await p.reload();
  await playable();
  await click("settings");
  await until("prefStatus", "このタブ内");
  await click("close");
  await click("openTrack");
  await click("fileTracksTab");
  await until("drafts", "自動保存を利用できません");
  await chartInput(chart);
  await click("importTrack");
  await until("title", "Drill");
  await click("go");
  await playing();
  await finished();
  await p.waitForSelector("#replays:enabled");
  await until("recordHint", "このタブ内");
  await click("replays");
  await q("cinema").check();
  await click("bestPlay");
  await p.waitForSelector("body.cinema #exitCinema:visible");
  await p.keyboard.press("Escape");
  await finished();
  await click("openEditors");
  await click("skyEdit");
  await click("skyPut");
  await p.waitForSelector("#backdrop .draftState:text('自動保存不可')");
  const [backup] = await Promise.all([
    p.waitForEvent("download"),
    click("skyExport"),
  ]);
  assert.equal(
    JSON.parse(fs.readFileSync(await backup.path())).background.length,
    2,
  );
  assert.deepEqual(errors, []);
  console.log("Storage blocked, tab-only take, Escape and manual backup PASS");
} finally {
  await browser.close();
}
