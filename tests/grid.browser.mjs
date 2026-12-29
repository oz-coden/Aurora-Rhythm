import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_BIN,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1180, height: 820 },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(20000);
  await page.context().setOffline(true);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const q = (id) => page.locator("#" + id);
  const click = (id) => q(id).click();
  const grid = q("grid");
  const count = () => page.locator("#glyphs button").count();
  const notes = async () => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      click("exportChart"),
    ]);
    return JSON.parse(
      (await (await file.createReadStream()).toArray()).join(""),
    ).notes;
  };
  await page.goto(pathToFileURL(process.cwd() + "/dist/index.html").href);
  await page.waitForSelector("#go:enabled");
  await click("openTrack");
  await click("fileTracksTab");
  await q("chartFile").setInputFiles({
    name: "grid.arc",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        formatVersion: 2,
        metadata: { title: "Grid", baseBpm: 120 },
        chartEndTime: 10000,
        notes: [{ time: 8500, lane: 1, type: "Tap" }],
      }),
    ),
  });
  await click("importTrack");
  await click("openEditors");
  await click("chartEdit");
  await grid.waitFor();
  async function layout() {
    await grid.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await grid.boundingBox();
    return (lane, ms) => ({
      x: x + ((lane + 0.5) * width) / 7,
      y: y + (1 - ms / 4000) * height,
    });
  }
  let at = await layout();
  const mouse = async (lane, ms, button = "left") => {
    const { x, y } = at(lane, ms);
    await page.mouse.click(x, y, { button });
  };
  const drag = async (start, end) => {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 4 });
    await page.mouse.up();
  };
  await mouse(1, 500);
  assert.equal(await count(), 1);
  await click("typeLong");
  assert.equal((await notes())[0].duration, 500);
  await click("typeSlide");
  assert.equal((await notes())[0].endLane, 2);
  await drag(at(1, 500), at(3, 1250));
  let first = (await notes())[0];
  assert.deepEqual(
    [first.time, first.lane, first.endLane, first.duration],
    [1250, 3, 4, 500],
  );
  await click("typeTap");
  assert.equal((await notes())[0].type, "Tap");
  await mouse(2, 2000);
  await drag(at(3, 1250), at(2, 2000));
  assert.equal(await count(), 2);
  assert.match(await q("editHint").innerText(), /重な/);
  await mouse(3, 1250, "right");
  assert.equal(await count(), 1);
  await click("noteUndo");
  assert.equal(await count(), 2);
  await click("noteRedo");
  assert.equal(await count(), 1);
  console.log(
    "Vertical placement, conversion, slide drag, conflict, right-click and undo PASS",
  );

  const device = await page.context().newCDPSession(page);
  const touch = (type, point) =>
    device.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: point ? [{ ...point, id: 1 }] : [],
    });
  async function tapMode(id) {
    const button = q(id);
    await button.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await button.boundingBox();
    const center = { x: x + width / 2, y: y + height / 2 };
    // A cancelled tap and a release over a different control must do nothing.
    await touch("touchStart", center);
    await touch("touchCancel");
    assert.equal(await button.getAttribute("aria-pressed"), "false");
    await touch("touchStart", center);
    await touch("touchMove", { ...center, y: y + height + 20 });
    await touch("touchEnd");
    assert.equal(await button.getAttribute("aria-pressed"), "false");
    // Some Chromium builds emit pointerup but no click after dragging notes.
    await button.evaluate((el) =>
      el.addEventListener(
        "click",
        (e) => {
          if (e.pointerType === "touch") e.stopImmediatePropagation();
        },
        { capture: true },
      ),
    );
    await button.tap();
    await q(id + '[aria-pressed="true"]').waitFor();
    at = await layout();
  }
  async function stroke(from, to, cancel = false) {
    await touch("touchStart", from);
    await touch("touchMove", to);
    if (cancel) {
      // Observe the erase preview and its rollback before starting the next
      // gesture. The number of committed notes is six throughout cancellation.
      const preview = page.locator("#glyphs .faded");
      await preview.nth(3).waitFor();
      await touch("touchCancel");
      await preview.first().waitFor({ state: "detached" });
    } else {
      await touch("touchEnd");
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  at = await layout();
  await stroke(at(1, 1000), at(5, 1000));
  assert.equal(await count(), 6);
  await click("noteUndo");
  assert.equal(await count(), 1);
  await click("noteRedo");
  assert.equal(await count(), 6);
  await stroke(at(1, 1000), at(1, 1500));
  // Keep the touch sequence on the grid. Exporting scrolls to the save
  // button and changes the sheet height when the download message appears.
  const moved = page.locator('#glyphs button[aria-pressed="true"]');
  assert.match(await moved.getAttribute("aria-label"), /1500 ms$/);
  await tapMode("eraseNotes");
  await stroke(at(2, 1000), at(5, 1000), true);
  assert.equal(await count(), 6);
  await stroke(at(2, 1000), at(5, 1000));
  assert.equal(await count(), 2);
  assert.deepEqual(
    (await notes()).filter((n) => n.time < 4000).map((n) => [n.lane, n.time]),
    [
      [1, 1500],
      [2, 2000],
    ],
  );
  await click("noteUndo");
  assert.equal(await count(), 6);
  await click("noteRedo");
  at = await layout();
  for (const [lane, time] of [
    [1, 1500],
    [2, 2000],
  ]) {
    await touch("touchStart", at(lane, time));
    await touch("touchEnd");
  }
  assert.equal(await count(), 0);
  await tapMode("paintNotes");
  await stroke(at(2, 500), at(2, 1000));
  assert.deepEqual(
    (await notes()).map((n) => n.time),
    [500, 625, 750, 875, 1000, 8500],
  );
  await click("noteUndo");
  assert.equal(await count(), 0);
  await q("eraseNotes").press("Enter");
  assert.equal(await q("eraseNotes").getAttribute("aria-pressed"), "true");
  await click("paintNotes");
  assert.equal(await q("paintNotes").getAttribute("aria-pressed"), "true");
  for (const [width, height] of [
    [320, 654],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    assert.ok(
      await page
        .locator("#editor .sheetBody")
        .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Touch paint, move, erase, cancellation, grouped undo and narrow layout PASS",
  );
} finally {
  await browser.close();
}
