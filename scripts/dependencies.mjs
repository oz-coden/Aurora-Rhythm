// Report direct imports between source modules. Use the project's bundler
// to distinguish erased TypeScript references from runtime imports.
import { readdirSync, readFileSync } from "node:fs";
import { relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { transformSync } from "esbuild";
import ts from "typescript";

const root = fileURLToPath(new URL("../src/", import.meta.url));
export function dependencies() {
  const result = new Map();
  for (const file of readdirSync(root, { recursive: true })
    .filter((f) => f.endsWith(".ts"))
    .sort()) {
    const source = readFileSync(resolve(root, file), "utf8");
    const imports = (code) =>
      new Set(
        ts
          .preProcessFile(code, true, true)
          .importedFiles.map((f) => f.fileName)
          .filter((path) => path.startsWith("."))
          .map((path) => relative(root, resolve(root, dirname(file), path))),
      );
    const declared = imports(source);
    const runtime = imports(
      transformSync(source, { loader: "ts", format: "esm" }).code,
    );
    const types = new Set([...declared].filter((f) => !runtime.has(f)));
    result.set(file, { runtime, types });
  }
  return result;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const graph = dependencies();
  let edges = 0,
    erased = 0;
  for (const [file, { runtime, types }] of graph) {
    edges += runtime.size;
    erased += types.size;
    const names = (items) =>
      [...items]
        .sort()
        .map((n) => n.replace(/\.ts$/, ""))
        .join(", ") || "-";
    console.log(
      file,
      "→",
      names(runtime),
      types.size ? "(type: " + names(types) + ")" : "",
    );
  }
  console.log(
    graph.size,
    "modules,",
    edges,
    "runtime edges,",
    erased,
    "type-only edges",
  );
}
