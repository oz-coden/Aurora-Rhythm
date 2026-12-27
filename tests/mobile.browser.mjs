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
  const fixture = {
    metadata: { title: "Touch", baseBpm: 120 },
    chartEndTime: 6000,
    notes: [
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

  for (const six of [false, true]) {
    if (six) {
      await page.setViewportSize({ width: 844, height: 390 });
      await tap("six");
      await page.evaluate(() => {
        document.documentElement.requestFullscreen = () =>
          Promise.reject(new DOMException("Fullscreen disabled"));
      });
    }
    await tap("fullscreen");
    await page.waitForSelector('#fullscreen[aria-pressed="true"]');
    assert.equal(await page.locator("#screenHint").isVisible(), six);
    assert.equal(
      await page.evaluate(
        () => document.fullscreenElement === document.documentElement,
      ),
      !six,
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
    const { anchor, points } = await page.evaluate(() => {
      const rect = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      if (rect("#board").bottom > rect("#keycaps").top + 1)
        throw Error("Lanes cover touch keys");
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
          return { x: x + width / 2, y: y + height / 2, id: id + 1 };
        },
      );
      return {
        anchor: window.anchor,
        points,
      };
    });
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
    await touch(3900);
    await page.waitForSelector("#demo:enabled");
    assert.equal(await page.locator("#score").textContent(), "1000000");
    assert.equal(await page.locator("#combo").textContent(), six ? "4" : "5");
    await tap("fullscreen");
    await page.waitForSelector('#fullscreen[aria-pressed="false"]');
    assert.equal(await page.locator("#screenHint").isVisible(), false);
    console.log(
      six ? "Landscape six-key fallback PASS" : "Portrait fullscreen PASS",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
