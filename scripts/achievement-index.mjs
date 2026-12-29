// Generate the companion index without shipping music or note data to the awards page.
import { readFileSync } from "node:fs";
import { levels, performanceKey } from "../src/performance.ts";
import { catalog } from "./catalog.mjs";
const charts = {};
const series = Object.fromEntries(
  Object.entries(catalog).map(([name, songs]) => [
    name,
    songs.map(([key]) => key),
  ]),
);
for (const [song, file] of Object.values(catalog).flat()) {
  const chart = JSON.parse(readFileSync("assets/" + file + ".arc"));
  for (const level of Object.keys(levels)) {
    for (const six of [false, true])
      for (const mirror of [false, true]) {
        if (level === "solo" && (six || mirror)) continue;
        charts[await performanceKey(song, chart, level, six, mirror)] =
          song + "/" + level;
      }
  }
}
console.log("export const series = " + JSON.stringify(series, null, 2) + ";");
console.log(
  "export const originals = " + JSON.stringify(charts, null, 2) + ";",
);
