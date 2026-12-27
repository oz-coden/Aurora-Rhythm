import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";

const npm = process.env.npm_execpath;
const dir = process.argv[2];
if (!npm || !dir) {
  throw Error(
    "Usage: npm run sdk:preview -- <Simpludify/test-results/packages>",
  );
}

// Keep the released lockfile intact. Install all exact-pin packages together.
const archives = readdirSync(dir)
  .filter((f) => /^simpludify-[a-z0-9-]+-\d+\.\d+\.\d+\.tgz$/.test(f))
  .map((f) => resolve(dir, f));
if (!archives.length) throw Error("No Simpludify package archives found");
execFileSync(
  process.execPath,
  [
    npm,
    "install",
    "--no-save",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    ...archives,
  ],
  { stdio: "inherit" },
);
const { TimeMapping } = await import("@simpludify/core");
if (typeof TimeMapping !== "function")
  throw Error(
    "The installed SDK lacks TimeMapping. Build the clock preview first.",
  );
