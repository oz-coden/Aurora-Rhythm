import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_BIN,
    args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
  });
  try {
    const p = await b.newPage({
      viewport: { width: 1100, height: 720 },
      acceptDownloads: true,
    });
    const errors = [];
    p.on("dialog", (d) => d.accept());
    p.on("pageerror", (e) => {
      console.log(String(e));
      errors.push(e.message);
    });
    p.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    const q = (sel) => p.locator(sel);
    const ready = () =>
      p.waitForFunction(() => document.querySelector("#demo:enabled"), null, {
        timeout: 70000,
      });
    const playing = () =>
      p.waitForFunction(
        () => document.body.classList.contains("playing"),
        null,
        { timeout: 30000 },
      );
    const vals = () =>
      p.evaluate(() =>
        ["score", "combo", "got", "hint", "position", "judge", "modeText"]
          .map((k) => document.getElementById(k).textContent)
          .concat(
            [...document.querySelectorAll("#grades b")].map(
              (b) => b.textContent,
            ),
          ),
      );
    await p.addInitScript(() => {
      const ramps = [];
      const hold = AudioParam.prototype.setValueAtTime;
      AudioParam.prototype.setValueAtTime = function (value, at) {
        ramps.push(["hold", value, at]);
        return hold.call(this, value, at);
      };
      const ramp = AudioParam.prototype.linearRampToValueAtTime;
      AudioParam.prototype.linearRampToValueAtTime = function (value, at) {
        ramps.push(["ramp", value, at]);
        return ramp.call(this, value, at);
      };
      const original = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer.duration < 0.1) return original.apply(this, args);
        window.schedule = {
          clock: this.context,
          anchor: args[0],
          duration: args[2] ?? this.buffer.duration - args[1],
          ramps: ramps.splice(0),
        };
        return original.apply(this, args);
      };
    });
    await p.goto(pathToFileURL(process.cwd() + "/dist/index.html").href);
    await ready();
    await q("#demo").click();
    await playing();
    // Check that the gain ramps use source time, independently of UI frame cadence.
    const assertFades = async () => {
      const { anchor, duration, ramps } = await p.evaluate(() => {
        const { anchor, duration, ramps } = window.schedule;
        return { anchor, duration, ramps };
      });
      const expected = [
        ["hold", 0, anchor],
        ["ramp", 1, anchor + 0.015],
        ["hold", 1, anchor + duration - 0.08],
        ["ramp", 0, anchor + duration],
      ];
      assert.equal(ramps.length, expected.length);
      for (const [i, [op, level, at]] of ramps.entries()) {
        const [kind, value, target] = expected[i];
        assert.equal(op, kind);
        assert.equal(level, value);
        assert.ok(
          Math.abs(at - target) < 1e-6,
          `gain event ${i} at ${at} instead of ${target}`,
        );
      }
    };
    await assertFades();
    await p.waitForTimeout(10010);
    console.log("auto mid", await vals());
    await ready();
    console.log("auto end", await vals());
    assert.equal((await vals())[0], "1000000");
    assert.equal((await vals())[1], "59");
    assert.equal((await vals())[2], "8 / 8");
    await q("#markers button").nth(5).click();
    await q("#swatches button").nth(7).click();
    await q("#shapes button").nth(1).click();
    await q("#strength").fill("55");
    const [file] = await Promise.all([
      p.waitForEvent("download"),
      q("#save").click(),
    ]);
    const result = JSON.parse(fs.readFileSync(await file.path()));
    console.log(result.auroraCues[5]);
    assert.equal(result.auroraCues[5].shape, "rain");
    assert.equal(result.auroraCues[5].strength, 55);
    await q("#undo").click();
    assert.notEqual(await q("#strength").inputValue(), "55");
    await q("#file").setInputFiles({
      name: "bad.arc",
      mimeType: "application/json",
      buffer: Buffer.from("{}"),
    });
    await p.waitForFunction(() =>
      document.getElementById("hint").textContent.includes("読み込めません"),
    );
    await q("#file").setInputFiles({
      name: "Afterglow.arc",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(result)),
    });
    await p.waitForFunction(() =>
      document.getElementById("hint").textContent.includes("読み込みました"),
    );
    assert.equal(await q("#strength").inputValue(), "55");
    console.log("Edit / export / undo / reject / reimport PASS");
    await q("#demo").click();
    await playing();
    await assertFades();
    await ready();
    console.log("segment", await vals());
    await q("#live").click();
    await q("#solo").click();
    await q("#go").click();
    await playing();
    // Deliver the first strike only after a miss has already been drawn.
    await p.waitForSelector("#stones .miss");
    await p.evaluate(() => {
      const { clock, anchor } = window.schedule;
      const stamp = clock.getOutputTimestamp();
      const target =
        stamp.performanceTime + (anchor + 2 - stamp.contextTime) * 1000;
      for (const [type, timeStamp] of [
        ["keydown", target],
        ["keyup", target + 55],
      ]) {
        const e = new KeyboardEvent(type, {
          code: "Space",
          bubbles: true,
          cancelable: true,
        });
        Object.defineProperty(e, "timeStamp", { value: timeStamp });
        document.querySelector(".simpludify").dispatchEvent(e);
      }
    });
    await p.waitForFunction(
      () => document.querySelector("#score").textContent === "0125000",
    );
    assert.equal((await vals())[2], "1 / 8");
    assert.equal(await q("#stones .hit").count(), 1);
    console.log("Late input updates score and markers PASS");
    await p.keyboard.press("Escape");
    await q("#endPlay").click();
    await ready();
    console.log("Escape", await vals());
    await q("#go").click();
    await playing();
    await p.waitForFunction(
      () => document.querySelector("#position").textContent === "00:02",
      null,
      { timeout: 10000 },
    );
    await p.keyboard.press("Space");
    await p.waitForTimeout(500);
    console.log("manual key", await vals());
    await ready();
    console.log("manual end", await vals());
    assert.equal(
      (await vals()).slice(7).reduce((a, x) => a + Number(x), 0),
      8,
    );
    await q("#retry").click();
    await playing();
    await p.evaluate(() => window.dispatchEvent(new Event("blur")));
    await q("#endPlay").click();
    await ready();
    console.log("Retry and blur PASS");
    assert.deepEqual(errors, []);
    console.log("PASS");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
