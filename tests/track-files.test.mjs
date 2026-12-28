import test from "node:test";
import assert from "node:assert/strict";
import { emptyChart, serializeChart } from "../src/chart.ts";
import { prepareTrack } from "../src/track-files.ts";
import { digest } from "../src/performance.ts";

const sample = emptyChart("Afterglow.mp3", 120, 26000);
const base = { key: "afterglow", name: "Afterglow.mp3" };
const file = new File(["local track"], "local.wav");
const arc = new File(
  [serializeChart(emptyChart("custom", 140, 6000))],
  "custom.arc",
);
const broken = new File(["{"], "broken.arc");

function fixture() {
  const decoded = [];
  const files = {
    sample,
    catalog: [],
    lookup: async () => undefined,
    async decode(source) {
      const audio = {
        source,
        value: { duration: 6 },
        releases: 0,
        release() {
          this.releases++;
        },
      };
      decoded.push(audio);
      return audio;
    },
  };
  return { files, decoded };
}

test("an imported chart uses the current audio without decoding it again", async () => {
  const { files, decoded } = fixture();
  const local = await prepareTrack(
    { kind: "files", song: file, bpm: 120 },
    base,
    files,
  );
  assert.equal(local.chart.chartEndTime, 6000);
  assert.equal(local.key, await digest(await file.arrayBuffer()));
  const next = await prepareTrack({ kind: "files", chart: arc }, local, files);
  assert.equal(next.chart.metadata.baseBpm, 140);
  assert.equal(next.audio, local.audio);
  assert.equal(next.original, file);
  assert.equal(decoded.length, 1);
});

test("invalid charts release newly decoded audio exactly once but never release the active track", async () => {
  const { files, decoded } = fixture();
  const current = await prepareTrack(
    { kind: "files", song: file, chart: arc },
    base,
    files,
  );
  for (const song of [file, undefined]) {
    await assert.rejects(
      prepareTrack({ kind: "files", song, chart: broken }, current, files),
      /JSON/,
    );
  }
  assert.deepEqual(
    decoded.map((a) => a.releases),
    [0, 1],
  );
});

test("draft recovery verifies the file contents before decoding and can use the library", async () => {
  const { files, decoded } = fixture();
  const draft = {
    song: await digest(await file.arrayBuffer()),
    filename: file.name,
    chart: await arc.text(),
  };
  const source = { kind: "draft", draft };
  await assert.rejects(prepareTrack(source, base, files), /local.wav/);
  files.lookup = async (key) => (key === draft.song ? file : undefined);
  await assert.rejects(
    prepareTrack(
      { ...source, song: new File(["other"], file.name) },
      base,
      files,
    ),
    /音源が異なります/,
  );
  assert.equal(decoded.length, 0);
  const next = await prepareTrack(source, base, files);
  assert.equal(next.original, file);
  assert.equal(next.audio.source, file);
  assert.equal(next.chart.metadata.title, "custom");
});

test("switching between built-in tracks clears the local file and keeps the sample lazy", async () => {
  const { files, decoded } = fixture();
  const chart = emptyChart("Track 2", 160, 6000);
  files.catalog.push({
    key: "second",
    name: "second.mp3",
    chart,
    audio: btoa("bytes"),
  });
  const next = await prepareTrack(
    { kind: "catalog", key: "second" },
    { ...base, original: file },
    files,
  );
  assert.equal(next.chart, chart);
  assert.equal(next.original, undefined);
  assert.equal(await next.audio.source.text(), "bytes");
  const first = await prepareTrack(
    { kind: "catalog", key: base.key },
    next,
    files,
  );
  assert.equal(first.audio, undefined);
  assert.equal(first.chart, sample);
  assert.equal(decoded.length, 1);
});
