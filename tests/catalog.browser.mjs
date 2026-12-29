import { chromium } from "playwright";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(50000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.context().setOffline(true);
  await p.goto(pathToFileURL(process.cwd() + "/dist/index.html").href);
  await p.waitForSelector("#demo:enabled");
  let current = "origin";
  for (const [key, title, tempo, series = "origin"] of [
    ["prism", "Prism Drift", "128"],
    ["fracture", "Time Fracture", "160→80→160"],
    ["overdrive", "Aurora Overdrive", "175→200"],
    ["night", "Night Current", "144"],
    ["tidal", "Tidal Circuit", "180", "ignition"],
    ["ember", "Ember Festival", "192", "ignition"],
    ["velvet", "Velvet Voltage", "200", "ignition"],
    ["hammer", "Rift Hammer", "220", "ignition"],
    ["singularity", "Aurora Singularity", "240→300", "ignition"],
    ["resetSample", "Afterglow", "120"],
  ]) {
    await p.click("#openTrack");
    await p.click('[data-level="veryHard"]');
    const toggle = (name) =>
      p.locator('#seriesChoices [aria-controls="' + name + 'List"]');
    assert.equal(await toggle(current).getAttribute("aria-pressed"), "true");
    if (series !== current) await toggle(series).click();
    current = series;
    assert.equal(await p.locator("#setlist .song:visible").count(), 5);
    assert.equal(
      await p.getAttribute('[data-level="veryHard"]', "aria-pressed"),
      "true",
    );
    assert.equal(
      await p
        .locator("#" + series + "List canvas")
        .first()
        .evaluate((c) => c.width > 0 && c.clientWidth > 0),
      true,
    );
    const card = p.locator("#" + key);
    assert.ok((await card.innerText()).includes(tempo));
    assert.ok(await card.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
    await card.click();
    await p.waitForSelector("#tracks", { state: "hidden" });
    assert.equal(await p.locator("#title").textContent(), title);
    await p.waitForSelector("#demo:enabled");
    console.log(title, "offline selection PASS");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
