import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.context().setOffline(true);
  await page.goto(pathToFileURL(process.cwd() + "/dist/index.html").href);
  const q = (id) => page.locator("#" + id);
  const click = (id) => q(id).click();
  const paused = () => page.waitForSelector("#pausePanel[open]");
  const value = (id) => q(id).textContent();
  const blur = () =>
    page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await click("demo");
  await q("demoSeek").waitFor();
  const box = await q("demoSeek").boundingBox();
  await page.mouse.click(box.x + box.width * 0.7, box.y + box.height / 2);
  await page.waitForFunction(
    () => document.querySelector("#demoSeek").valueAsNumber > 16000,
  );
  await click("go");
  await paused();
  const later = Number(await q("pauseSlider").inputValue());
  assert.ok(later >= 16000);
  await click("backFive");
  assert.equal(Number(await q("pauseSlider").inputValue()), later - 5000);
  await click("forwardFive");
  assert.equal(Number(await q("pauseSlider").inputValue()), later);
  await q("pauseSlider").fill("3000");
  await click("continuePlay");
  await page.waitForFunction(
    () => document.querySelector("#position").textContent === "00:03",
  );
  await blur();
  await paused();
  assert.ok(Number(await q("pauseSlider").inputValue()) < 9000);
  await click("endPlay");
  await page.waitForSelector("#demo:enabled");
  console.log("Demo waveform seek, paused seek and blur PASS");
  await page.setViewportSize({ width: 320, height: 640 });
  await click("openTrack");
  for (const target of [
    "fileHeading",
    "savedHeading",
    "draftHeading",
    "trackOptions",
  ]) {
    await page.click('[aria-controls="' + target + '"]');
    assert.ok(
      await q(target).evaluate((e) => {
        const box = e.getBoundingClientRect(),
          body = document.querySelector("#trackBody").getBoundingClientRect();
        return (
          document.activeElement === e &&
          box.top >= body.top - 1 &&
          box.bottom <= body.bottom + 1 &&
          body.right <= innerWidth
        );
      }),
      target,
    );
  }
  await click("trackClose");
  await click("go");
  await page.waitForSelector("body.playing");
  assert.ok(await q("demoSeek").isHidden());
  await page.waitForFunction(
    () => document.querySelector("#position").textContent === "00:02",
  );
  await blur();
  await paused();
  assert.ok(await q("pauseSlider").isHidden());
  const position = await value("position"),
    score = await value("score");
  await page.keyboard.press("Escape");
  assert.ok(await q("pausePanel").isVisible());
  await page.setViewportSize({ width: 844, height: 390 });
  await click("continuePlay");
  await page.waitForFunction(
    () => document.querySelector("#dt").textContent === "RESUME",
  );
  assert.equal(await value("position"), position);
  assert.equal(await value("score"), score);
  await page.waitForFunction(
    () => document.querySelector("#position").textContent === "00:04",
  );
  await page.keyboard.press("Escape");
  await paused();
  await click("restartPlay");
  await page.waitForFunction(
    () => document.querySelector("#dt").textContent === "READY",
  );
  assert.equal(await value("position"), "00:00");
  await click("go");
  await paused();
  await click("endPlay");
  await page.waitForSelector("#demo:enabled");
  assert.deepEqual(errors, []);
  console.log("Track links, pause, resume, restart and exit PASS");
} finally {
  await browser.close();
}
