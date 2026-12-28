import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(45000);
  const q = (id) => p.locator("#" + id);
  const click = (id) => q(id).click();
  const text = (id) => q(id).textContent();
  const ready = () => p.waitForSelector("#demo:enabled");
  const fit = async (id) =>
    assert.ok(
      await q(id).evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      id,
    );
  await p.context().setOffline(true);
  await p.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      // Use a fixed output clock for deterministic hardware timestamps in Chromium.
      if (this.buffer.duration > 0.1) {
        const ctx = this.context,
          origin = performance.now() - 1000 * ctx.currentTime;
        ctx.getOutputTimestamp = () => {
          const now = performance.now();
          return { performanceTime: now, contextTime: (now - origin) / 1000 };
        };
        window.anchor = origin + args[0] * 1000;
      }
      return start.apply(this, args);
    };
  });
  await p.goto(pathToFileURL(process.cwd() + "/dist/index.html").href);
  await ready();
  await click("settings");
  await q("mirror").check();
  await click("viewPrefsTab");
  await p.click("#appearance summary");
  for (const [id, option] of [
    ["noteShape", "diamond"],
    ["notePalette", "hands"],
    ["noteSize", "130"],
    ["timingPosition", "line"],
  ])
    await q(id).selectOption(option);
  await q("leftColor").fill("#7bf4c4");
  await q("reactive").uncheck();
  await fit("dialog");
  await click("close");
  await p.reload();
  await ready();
  assert.ok(await q("mirrorBadge").isVisible());
  await click("settings");
  assert.equal(await q("noteShape").inputValue(), "diamond");
  assert.equal(await q("notePalette").inputValue(), "hands");
  assert.equal(await q("leftColor").inputValue(), "#7bf4c4");
  assert.equal(await q("timingPosition").inputValue(), "line");
  assert.equal(await q("reactive").isChecked(), false);
  await click("close");
  await click("openTrack");
  await click("fileTracksTab");
  await q("chartFile").setInputFiles({
    name: "mirror.arc",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        formatVersion: 2,
        metadata: { title: "Mirror test", baseBpm: 120 },
        chartEndTime: 2300,
        notes: [
          { lane: 1, time: 600, type: "Tap" },
          { lane: 3, time: 1200, type: "Tap" },
          { lane: 5, time: 1200, type: "Tap" },
        ],
      }),
    ),
  });
  await click("importTrack");
  await p.waitForSelector("#tracks", { state: "hidden" });
  const run = async (code) => {
    await click("go");
    await p.waitForSelector("body.playing");
    await p.evaluate((code) => {
      const start = window.anchor;
      for (const [type, at] of [
        ["keydown", 600],
        ["keyup", 650],
      ]) {
        const e = new KeyboardEvent(type, {
          code,
          bubbles: true,
          cancelable: true,
        });
        Object.defineProperty(e, "timeStamp", { value: start + at });
        document.querySelector(".simpludify").dispatchEvent(e);
      }
    }, code);
    await ready();
    await click("showResults");
    await q("bestDelta").waitFor();
  };
  await run("KeyS");
  assert.equal(await text("score"), "0000000");
  assert.ok(await q("scoreHistory").isHidden());
  await click("resultClose");
  await run("KeyL");
  assert.equal(await text("score"), "0333333");
  assert.match(await text("bestDelta"), /更新.*333,333/);
  assert.match(await text("resultTitle"), /MIRROR/);
  await p.click("#scoreHistory summary");
  assert.equal(await p.locator("#scorePlot circle").count(), 2);
  await p.click("#patternDetails summary");
  assert.match(await text("patternRows"), /同時押し/);
  await fit("resultBody");
  await p.locator("#patternRows button").first().click();
  await p.waitForSelector("#drill[open]");
  await click("drillClose");
  await click("settings");
  await q("mirror").uncheck();
  await click("close");
  await ready();
  assert.equal(await text("best"), "—");
  await click("settings");
  await q("mirror").check();
  await click("close");
  await p.waitForSelector("#replays:enabled");
  assert.equal(await text("best"), "333,333");
  await click("replays");
  await click("bestPlay");
  await p.waitForSelector("body.playing");
  await ready();
  assert.equal(await text("score"), "0333333");
  await click("showResults");
  assert.ok(await q("bestDelta").isHidden());
  assert.ok(await q("scoreHistory").isHidden());
  assert.deepEqual(errors, []);
  console.log(
    "Visual preferences, mirrored keys and records, score trend and practice PASS",
  );
} finally {
  await browser.close();
}
