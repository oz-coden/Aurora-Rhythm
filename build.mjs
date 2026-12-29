import { createHash } from "node:crypto";
import { awardModule, awardIndex } from "./scripts/achievement-index.mjs";
import { catalog } from "./scripts/catalog.mjs";
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const read = (path) => readFileSync(path, "utf8");
const chart = read("assets/Afterglow.arc");
const tracks = Object.entries(catalog).flatMap(([series, songs]) =>
  songs
    .filter(([key]) => key !== "afterglow")
    .map(([key, name, color]) => ({
      key,
      color,
      series,
      name: name + ".mp3",
      chart: JSON.parse(read("assets/" + name + ".arc")),
      audio: readFileSync("assets/" + name + ".mp3").toString("base64"),
    })),
);
const result = await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  write: false,
  minify: true,
  target: "es2022",
  outfile: "app.js",
  format: "iife",
  metafile: true,
  legalComments: "eof",
  define: {
    AWARD_INDEX: JSON.stringify(awardIndex),
    SAMPLE: chart,
    BUNDLED_HASHES: JSON.stringify(
      Object.fromEntries(
        [{ key: "afterglow", name: "Afterglow.mp3" }, ...tracks].map(
          ({ key, name }) => [
            key,
            createHash("sha256")
              .update(readFileSync("assets/" + name))
              .digest("hex"),
          ],
        ),
      ),
    ),
    TRACKS: JSON.stringify(tracks),
    MUSIC: JSON.stringify(
      readFileSync("assets/Afterglow.mp3").toString("base64"),
    ),
    PEAKS: read("assets/peaks.json"),
  },
});
const get = (ext) => result.outputFiles.find((x) => x.path.endsWith(ext)).text;
const pkgs = [
  "@simpludify/web",
  "pixi.js",
  "@pixi/colord",
  "@xmldom/xmldom",
  "earcut",
  "eventemitter3",
  "gifuct-js",
  "ismobilejs",
  "js-binary-schema-parser",
  "parse-svg-path",
  "tiny-lru",
  "@webgpu/types",
  "@types/earcut",
];
const notices = pkgs
  .map((name) => {
    const f =
      name === "@pixi/colord"
        ? "third-party/colord/LICENSE.md"
        : "node_modules/" + name + "/LICENSE";
    const pkg = JSON.parse(read("node_modules/" + name + "/package.json"));
    const title =
      name === "@simpludify/web"
        ? "Simpludify (@simpludify/*)"
        : name + " " + pkg.version;
    return title + "\n" + read(f).trim();
  })
  .join("\n\n");
const companion = awardModule();
const html = read("index.html")
  .replace("AWARD_HASH", createHash("sha256").update(companion).digest("hex"))
  .replace(
    "SIMPLUDIFY_VERSION",
    JSON.parse(read("node_modules/@simpludify/web/package.json")).version,
  )
  .replace("/* ENGINE */", () => get(".css"))
  .replace("/* LOCAL */", () => read("src/style.css"))
  .replace("/* APP */", () => get(".js").replace(/<\/script/gi, "<\\/script"))
  .replace("NOTICES", () =>
    notices.replaceAll("&", "&amp;").replaceAll("<", "&lt;"),
  );
mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", html);
writeFileSync("dist/aurora-index.js", companion);
console.log(
  "Bundled",
  Object.keys(result.metafile.inputs).length,
  "files,",
  html.length,
  "characters",
);
