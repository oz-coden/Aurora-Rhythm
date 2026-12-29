import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().setOffline(true);
  const device = await page.context().newCDPSession(page);
  const tap = (id) => page.locator("#" + id).tap();
  // Give Chromium's emulated output device a stable clock. Send touch
  // timestamps in that same clock, independently of software rendering speed.
  await page.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.duration < 0.1) return start.apply(this, args);
      const ctx = this.context,
        origin = performance.now() - 1000 * ctx.currentTime;
      ctx.getOutputTimestamp = () => {
        const now = performance.now();
        return { performanceTime: now, contextTime: (now - origin) / 1000 };
      };
      window.anchor = performance.timeOrigin + origin + args[0] * 1000;
      return start.apply(this, args);
    };
  });
  await page.goto(pathToFileURL(process.cwd() + "/dist/index.html").href);
  await page.waitForSelector("#go:enabled");
  await tap("openTrack");
  await tap("fileTracksTab");
  const fixture = {
    formatVersion: 2,
    metadata: { title: "Touch", baseBpm: 120 },
    // Allow software-rendered sessions to deliver every touch before the result.
    chartEndTime: 12000,
    notes: [
      { time: 5000, lane: 1, type: "Slide", duration: 900, endLane: 3 },
      { time: 6500, lane: 5, type: "Tap" },
      { time: 6900, lane: 4, type: "Tap" },
      { time: 7300, lane: 5, type: "Tap" },
      { time: 8000, lane: 6, type: "Slide", duration: 400, endLane: 4 },
      { time: 700, lane: 0, type: "Tap" },
      { time: 1800, lane: 1, type: "Tap" },
      { time: 1800, lane: 4, type: "Tap" },
      {
        time: 3000,
        lane: 2,
        type: "Long",
        duration: 900,
        requireRelease: true,
      },
    ],
  };
  await page.locator("#chartFile").setInputFiles({
    name: "Touch.arc",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await tap("importTrack");
  await page.waitForSelector("#tracks", { state: "hidden" });

  for (const mode of ["portrait", "landscape", "fallback"]) {
    const six = mode === "fallback";
    if (mode === "landscape")
      await page.setViewportSize({ width: 844, height: 390 });
    if (six) {
      await tap("six");
      await page.evaluate(() => {
        document.documentElement.requestFullscreen = () =>
          Promise.reject(new DOMException("Fullscreen disabled"));
      });
    }
    await tap("settings");
    await tap("viewPrefsTab");
    if (mode === "portrait") {
      await page.fill("#speed", "10");
      await tap("speedDown");
      assert.equal(await page.inputValue("#speed"), "9.95");
      await tap("speedUp");
      assert.equal(await page.inputValue("#speed"), "10.00");
    } else {
      if (six) await page.locator("#lineGap").press("End");
      else await tap("lineEdge");
      await page.selectOption("#lineWeight", "10");
      assert.equal(
        await page.locator("#lineGap").inputValue(),
        six ? "240" : "6",
      );
    }
    await tap("close");
    if (mode !== "landscape") {
      await tap("fullscreen");
      await page.waitForSelector('#fullscreen[aria-pressed="true"]');
    }
    assert.equal(await page.locator("#screenHint").isVisible(), six);
    assert.equal(
      await page.evaluate(
        () => document.fullscreenElement === document.documentElement,
      ),
      mode === "portrait",
    );
    await tap("go");
    await page.waitForSelector("body.focusPlay");
    // Wait for the browser and engine to complete the viewport change.
    await page.waitForFunction(() => {
      const board = document.querySelector("#board").getBoundingClientRect();
      const canvas = document
        .querySelector(".simpludify canvas")
        .getBoundingClientRect();
      return (
        Math.abs(canvas.height - board.height) < 3 &&
        Math.abs(canvas.width - board.width) < 4
      );
    });
    const { anchor, points } = await page.evaluate((wide) => {
      const rect = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      const board = rect("#board"),
        row = rect("#keycaps");
      if (board.bottom > row.top + 1) throw Error("Lanes cover key faces");
      const hitY =
        board.bottom -
        (board.height * Number(document.querySelector("#lineGap").value)) / 720;
      if (
        wide &&
        (board.width < innerWidth * 0.9 || board.height < innerHeight * 0.63)
      )
        throw Error("Landscape play area too small");
      const points = Array.from(
        document.querySelectorAll("#keycaps button"),
        (b, id) => {
          const { x, y, width, height } = b.getBoundingClientRect();
          if (!width) return null;
          if (
            x < 0 ||
            y < 0 ||
            x + width > innerWidth ||
            y + height > innerHeight
          )
            throw Error("Touch key outside viewport");
          // The whole column is playable from a quarter-lane above the
          // line to the bottom edge, including the gutters between keys.
          const top = hitY - board.height * 0.25;
          if (Math.abs(y - top) > 1) throw Error("Incorrect reach " + id);
          for (const px of [x + 1, x + width - 1]) {
            for (const py of [top + 2, hitY, row.top, row.bottom - 8])
              if (document.elementFromPoint(px, py) !== b)
                throw Error("Unplayable lane edge " + id);
            if (document.elementFromPoint(px, top - 2) === b)
              throw Error("Hit area too tall " + id);
          }
          const face = parseFloat(getComputedStyle(b, "::before").top);
          if (Math.abs(y + face - row.top - (wide ? 3 : 4)) > 1)
            throw Error("Key face moved " + id);
          if (wide && (width < 96 || height < 110))
            throw Error("Small landscape target");
          return {
            x: x + width / 2,
            y: hitY - board.height * 0.2,
            id: id + 1,
          };
        },
      );
      return { anchor: window.anchor, points };
    }, mode !== "portrait");
    assert.equal(points.filter(Boolean).length, six ? 6 : 8);
    const touch = (time, ...keys) =>
      device.send("Input.dispatchTouchEvent", {
        type: keys.length ? "touchStart" : "touchEnd",
        timestamp: (anchor + time) / 1000,
        touchPoints: keys.map((i) => points[i]),
      });
    if (!six) {
      await touch(700, 7);
      await touch(790);
    }
    await touch(1800, 1, 4);
    await touch(1900);
    await touch(3000, 2);
    if (mode !== "portrait")
      await device.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        timestamp: (anchor + 3450) / 1000,
        touchPoints: [{ ...points[3], id: points[2].id }],
      });
    await touch(3900);
    await touch(5000, 1);
    for (const lane of [2, 3]) {
      await device.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        timestamp: (anchor + 5000 + 450 * (lane - 1) - 145) / 1000,
        touchPoints: [{ ...points[lane], id: points[1].id }],
      });
    }
    await touch(6000);
    // Ordinary taps can be joined in either direction without lifting.
    await touch(6500, 5);
    for (const [time, lane] of [
      [6900, 4],
      [7300, 5],
    ]) {
      await device.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        timestamp: (anchor + time) / 1000,
        touchPoints: [{ ...points[lane], id: points[5].id }],
      });
    }
    await touch(7400);
    // One event crosses two keys. The intermediate step must not disappear.
    await touch(8000, 6);
    await device.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      timestamp: (anchor + 8400) / 1000,
      touchPoints: [{ ...points[4], id: points[6].id }],
    });
    await touch(8500);
    await page.waitForSelector("#demo:enabled");
    assert.equal(await page.locator("#score").textContent(), "1000000");
    assert.equal(await page.locator("#combo").textContent(), six ? "13" : "14");
    assert.equal(await page.locator("body.widePlay").count(), 0);
    if (mode !== "landscape") await tap("fullscreen");
    await page.waitForSelector('#fullscreen[aria-pressed="false"]');
    assert.equal(await page.locator("#screenHint").isVisible(), false);
    console.log("Mobile touch", mode, "PASS");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
