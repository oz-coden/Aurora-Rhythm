import { readFileSync } from "node:fs";
import { performanceKey } from "../src/performance.ts";
import { auto, units } from "../src/rules.ts";
import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1160, height: 756 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(String(e));
  });
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  const q = (id) => page.locator("#" + id);
  const click = (id) => q(id).click();
  const text = (id) => q(id).textContent();
  const wait = (id, fragment) =>
    page.waitForFunction(
      ([id, t]) => document.getElementById(id).textContent.includes(t),
      [id, fragment],
    );
  const done = () => page.waitForSelector("#demo:enabled");
  const ready = () => page.waitForSelector("body.playing");
  const range = (id, v) =>
    q(id).evaluate((e, v) => {
      e.value = v;
      e.dispatchEvent(new Event("input"));
    }, String(v));
  const fit = async (id) =>
    assert.ok(
      await q(id).evaluate(
        (e) =>
          e.scrollWidth <= e.clientWidth + 1 &&
          document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      id + " width",
    );
  await page.context().setOffline(true);
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    window.clips = [];
    const buffers = new Set();
    window.feedback = [];
    AudioBufferSourceNode.prototype.start = function (...args) {
      const ok = start.apply(this, args),
        [anchor, offset, duration] = args;
      if (this.buffer.duration < 0.1) {
        window.feedback.push(Math.round(this.buffer.duration * 1000));
        return ok;
      }
      buffers.add(this.buffer);
      window.clips.push({
        reused: buffers.size === 1,
        rate: this.playbackRate.value,
        hz: this.buffer.sampleRate,
        anchor,
        offset,
        duration,
      });
      // Deliver timestamped physical key edges against the actual audio anchor.
      const strokes = window.strokes;
      if (strokes?.length) {
        window.strokes = null;
        const ctx = this.context;
        setTimeout(
          () => {
            const out = ctx.getOutputTimestamp();
            const base =
              out.performanceTime > 0 &&
              Math.abs(performance.now() - out.performanceTime) < 350
                ? out.performanceTime + 1000 * (anchor - out.contextTime)
                : performance.now() + 1000 * (anchor - ctx.currentTime);
            for (const [code, time] of strokes) {
              for (const [event, dt] of [
                ["keydown", 0],
                ["keyup", 45],
              ]) {
                const e = new KeyboardEvent(event, {
                  code,
                  cancelable: true,
                  bubbles: true,
                });
                Object.defineProperty(e, "timeStamp", {
                  value: base + time + dt,
                });
                document.querySelector(".simpludify").dispatchEvent(e);
              }
            }
          },
          Math.max(0, (anchor - ctx.currentTime) * 1000 - 100),
        );
      }
      return ok;
    };
  });
  await page.goto(pathToFileURL(process.cwd() + "/dist/index.html").href);
  await done();
  await click("learn");
  await fit("lesson");
  assert.equal(await text("trainerKey"), "F");
  await page.evaluate(() => {
    const n = document.querySelector("#trainingNote");

    // Use the displayed trajectory to send a deterministic key timestamp.
    const wake =
      document.timeline.currentTime + (parseFloat(n.style.bottom) - 16) * 20;
    const e = new KeyboardEvent("keydown", { code: "KeyF", bubbles: true });
    Object.defineProperty(e, "timeStamp", { value: wake });
    document.querySelector("#trainerKey").dispatchEvent(e);
  });
  await wait("lessonReply", "成功");
  await click("lessonNext");
  assert.equal(await text("trainerKey"), "J");
  await click("lessonNext");
  assert.equal(await text("trainerKey"), "SPACE");
  await click("lessonNext");
  assert.ok(await q("lesson").isHidden());
  await click("solo");
  await click("six");
  assert.ok(await q("solo").isDisabled());
  assert.equal(await text("length"), "29 NOTES");
  assert.equal(await page.locator("#keycaps button:visible").count(), 6);
  await click("settings");
  await click("soundPrefsTab");
  await range("strike", 48);
  await range("verdict", 21);
  await click("viewPrefsTab");
  const speed = q("speed");
  assert.equal(await speed.inputValue(), "1.00");
  assert.match(await text("speedValue"), /1941 ms/);
  await speed.fill("12");
  await speed.press("Enter");
  assert.equal(await speed.inputValue(), "10.00");
  assert.ok(await q("speedUp").isDisabled());
  await click("speedDown");
  assert.equal(await speed.inputValue(), "9.95");
  await speed.fill("0.1");
  await speed.blur();
  assert.equal(await speed.inputValue(), "0.50");
  assert.ok(await q("speedDown").isDisabled());
  await q("speedUp").hover();
  await page.mouse.down();
  await page.waitForFunction(
    () => document.querySelector("#speed").valueAsNumber >= 0.6,
  );
  await page.mouse.up();
  const held = await speed.inputValue();
  await page.waitForTimeout(180);
  assert.equal(await speed.inputValue(), held);
  await speed.fill("");
  await speed.blur();
  assert.equal(await speed.inputValue(), held);
  await speed.fill("4.52");
  await speed.blur();
  assert.equal(await speed.inputValue(), "4.50");
  assert.match(await text("speedValue"), /431 ms/);
  const note = page.locator("#linePreview b");
  assert.equal(await note.evaluate((n) => n.getAnimations().length), 0);
  await q("calm").uncheck();
  await page.waitForFunction(
    () => document.querySelector("#linePreview b").getAnimations().length,
  );
  const travel = await note.evaluate((n) =>
    n.getAnimations()[0].effect.getTiming().duration / 2,
  );
  assert.equal(Math.round(travel), 431);
  await q("calm").check();
  await range("alpha", 70);
  await range("lineGap", 180);
  assert.match(await text("speedValue"), /353 ms/);
  await q("lineWeight").selectOption("10");
  await click("playPrefsTab");
  await page.locator("#bindings button").nth(1).click();
  await page.keyboard.press("a");
  await click("close");
  await page.reload();
  await done();
  assert.equal(await text("length"), "48 NOTES");
  assert.equal(
    await page.locator("#keycaps button:visible").first().textContent(),
    "A",
  );
  await click("settings");
  assert.equal(await q("strike").inputValue(), "48");
  assert.equal(await q("verdict").inputValue(), "21");
  assert.equal(await speed.inputValue(), "4.50");
  assert.equal(await q("lineGap").inputValue(), "180");
  assert.equal(await q("lineWeight").inputValue(), "10");
  await click("viewPrefsTab");
  await click("lineReset");
  assert.equal(await q("lineGap").inputValue(), "60");
  assert.equal(await q("lineWeight").inputValue(), "6");
  assert.equal(await q("alpha").inputValue(), "70");
  await click("close");
  await click("openTrack");
  await click("fileTracksTab");
  assert.ok(await page.locator('[data-level="solo"]').isDisabled());
  await fit("tracks");
  const chart = {
    formatVersion: 2,
    metadata: { title: "Custom chart", baseBpm: 120 },
    chartEndTime: 1900,
    notes: [
      { time: 400, lane: 0, type: "Tap" },
      { time: 650, lane: 1, type: "Tap" },
      { time: 1050, lane: 2, type: "Tap" },
      { time: 1400, lane: 3, type: "Tap" },
    ],
  };
  await q("chartFile").setInputFiles({
    name: "user.arc",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(chart)),
  });
  await click("importTrack");
  await wait("title", "Custom chart");
  assert.equal(await text("length"), "3 NOTES");
  console.log("6K, import, remapped keys and settings reload PASS");
  await page.evaluate(
    () =>
      (window.strokes = [
        ["KeyA", 626],
        ["KeyD", 1074],
        ["KeyF", 1423],
      ]),
  );
  await page.evaluate(() => {
    window.sides = new Set();
    const dt = document.querySelector("#dt");
    new MutationObserver(() => window.sides.add(dt.className)).observe(dt, {
      attributes: true,
    });
  });
  await click("go");
  await ready();
  // The playing class is set before the HUD paints its first frame.
  await q("meter").waitFor({ state: "visible" });
  await done();
  assert.ok(await q("meter").isHidden());
  assert.match(await text("meterLabel"), /CLEAR/);
  assert.deepEqual(
    await page.evaluate(() => Array.from(window.sides).filter(Boolean).sort()),
    ["FAST", "SLOW"],
  );
  const audio = await page.evaluate(() => window.feedback);
  // Synthetic edges are delivered in one batch. Judgments follow song time.
  assert.equal(audio.filter((n) => n === 22).length, 1);
  assert.equal(audio.filter((n) => n === 68).length, 3);
  await page.waitForSelector("#replays:enabled");
  console.log(
    "manual result",
    await text("judge"),
    await text("score"),
    await text("hint"),
  );
  assert.equal(await text("score"), "1000000");
  assert.equal(await text("judge"), "ALL AURORA");
  await click("showResults");
  assert.equal(await text("resultRank"), "SSS");
  assert.match(await text("resultMarks"), /CLEARAA · ALL AURORA/);
  assert.deepEqual(
    await page.locator("#performanceMetrics b").allTextContents(),
    ["100.00%", "100.00%", "100.00%"],
  );
  assert.doesNotMatch(await text("results"), /過剰入力|減点なし/);
  assert.doesNotMatch(await text("resultMarks"), /光完成/);
  assert.ok(await q("lightInfo").isHidden());
  assert.equal(await text("fastTotal"), "FAST　1");
  assert.equal(await text("slowTotal"), "SLOW　2");
  await fit("results");
  await click("resultClose");
  await click("six");
  assert.equal(await text("length"), "4 NOTES");
  assert.equal(await text("best"), "—");
  await click("progressOpen");
  await wait("chartRows", "HARD");
  assert.doesNotMatch(await text("chartRows"), /ALL AURORA/);
  await click("tabMedals");
  await wait("totalStats", "成功打鍵3");
  assert.equal(await text("danTitle"), "未認定");
  assert.match(await text("totalStats"), /通し演奏1/);
  await click("progressClose");
  await click("six");
  await wait("best", "1,000,000");
  await click("replays");
  await click("bestPlay");
  await ready();
  await done();
  assert.equal(await text("score"), "1000000");
  console.log("FAST/SLOW, rank, badges, separate records and replay PASS");
  await click("practice");
  await q("drillFrom").fill("1.6");
  await q("drillTo").fill("1.9");
  assert.ok(await q("drillStart").isDisabled());
  await q("drillFrom").fill("0.4");
  await q("drillTo").fill("0.9");
  await range("practiceRate", 50);
  await q("loop").check();
  await page.evaluate(() => (window.strokes = [["KeyA", 500]]));
  await click("drillStart");
  await ready();
  await wait("hint", "2 周目");
  console.log("second pass", await text("hint"));
  assert.match(await text("hint"), /1,000,000/);
  const clips = await page.evaluate(() => window.clips);
  assert.ok(clips.length >= 3);
  for (const clip of clips.slice(-2)) {
    assert.equal(clip.rate, 0.5);
    assert.equal(clip.hz, clips[0].hz);
    assert.ok(clip.reused);
    assert.equal(clip.offset, 0.4);
    assert.ok(Math.abs(clip.duration - 0.5) < 0.001);
  }
  await page.keyboard.press("Escape");
  await click("endPlay");
  await done();
  await click("practice");
  await q("loop").uncheck();
  await q("drillFrom").fill("0.4");
  await q("drillTo").fill("0.9");
  await range("practiceRate", 50);
  await click("drillStart");
  await ready();
  await done();
  await click("showResults");
  assert.equal(await text("resultAgain"), "同じ区間を再練習");
  await click("resultAgain");
  await ready();
  await done();
  const retry = await page.evaluate(() => window.clips.at(-1));
  assert.equal(retry.rate, 0.5);
  assert.equal(retry.offset, 0.4);
  assert.ok(Math.abs(retry.duration - 0.5) < 0.001);
  await click("showResults");
  await click("resultTrack");
  await page.waitForSelector("#tracks[open]");
  await click("trackClose");
  await page.reload();
  await done();
  await page.setViewportSize({ width: 375, height: 812 });
  await click("progressOpen");
  await wait("chartRows", "HARD");
  await fit("progressPanel");
  await click("tabMedals");
  assert.match(await text("totalStats"), /通し演奏1/);
  await fit("progressPanel");
  await click("tabHistory");
  assert.match(await text("historyRows"), /Custom chart.*SSS.*ALL AURORA/s);
  await fit("progressPanel");
  await click("progressClose");
  await click("practice");
  await fit("drill");
  await click("drillClose");
  await click("settings");
  await fit("dialog");
  await click("close");
  // Even a perfect, reproducible old replay and its summary must stay out of new scores.
  const sample = JSON.parse(readFileSync("assets/Afterglow.arc", "utf8"));
  const k = await performanceKey("afterglow", sample, "full");
  const take = {
    at: 1,
    events: auto(sample.notes),
    points: 1e6,
    max: units(sample.notes),
  };
  await page.evaluate(
    ([key, take]) =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open("aurora.rhythm");
        req.onsuccess = () => {
          const db = req.result,
            tx = db.transaction("takes", "readwrite");
          const store = tx.objectStore("takes");
          store.put({ best: take, latest: take }, key);
          store.put(
            {
              id: key,
              title: "Old record",
              six: false,
              level: "full",
              rating: 6,
              at: 1,
              points: 1e6,
              qualifyingPoints: 1e6,
              combo: 59,
              plays: 99,
              clears: 99,
              hits: 999,
              fullCombos: 99,
              fc: true,
              lights: true,
              perfect: true,
            },
            "progress:" + key,
          );
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      }),
    [k, take],
  );
  await click("six");
  await page.reload();
  await done();
  await click("progressOpen");
  await wait("progressSong", "0 / 4");
  assert.doesNotMatch(await text("chartRows"), /ALL AURORA/);
  await click("tabMedals");
  assert.match(await text("totalStats"), /通し演奏1/);
  assert.equal(await text("danTitle"), "未認定");
  await click("tabHistory");
  assert.match(await text("historyRows"), /Custom chart/);
  assert.doesNotMatch(await text("historyRows"), /Old record/);
  await click("progressClose");
  assert.equal(await text("best"), "—");
  assert.ok(await q("replays").isDisabled());
  assert.equal(await q("strike").inputValue(), "48");
  console.log(
    "Previous scores and progress isolated, new scores and settings retained PASS",
  );
  await click("openTrack");
  await click("fileTracksTab");
  await q("chartFile").setInputFiles({
    name: "hold.arc",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        formatVersion: 2,
        metadata: { title: "Hold", baseBpm: 120 },
        chartEndTime: 2000,
        notes: [{ time: 500, type: "Long", lane: 0, duration: 1000 }],
      }),
    ),
  });
  await click("importTrack");
  await wait("title", "Hold");
  await page.evaluate(() => (window.strokes = [["Space", 500]]));
  await click("go");
  await ready();
  await done();
  assert.equal(await text("got"), "1 / 1");
  await click("showResults");
  assert.match(await text("lightInfo"), /始点 1 \/ 1.*保持 0 \/ 1/);
  assert.doesNotMatch(await text("resultMarks"), /光完成/);
  await fit("results");
  await click("resultClose");
  assert.deepEqual(errors, []);
  console.log(
    "Half-speed loop, timing, ESC, practice isolation and cross-song history PASS",
  );
} finally {
  await browser.close();
}
