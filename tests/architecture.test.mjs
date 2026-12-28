import assert from "node:assert/strict";
import test from "node:test";
import { dependencies } from "../scripts/dependencies.mjs";

const graph = dependencies();

test("internal runtime imports are acyclic, ignoring erased type references", () => {
  const path = [],
    seen = new Set();
  function visit(name) {
    assert.ok(!path.includes(name), [...path, name].join(" -> "));
    if (seen.has(name)) return;
    assert.ok(graph.has(name), "Unresolved module " + name);
    path.push(name);
    for (const dep of graph.get(name).runtime) visit(dep);
    path.pop();
    seen.add(name);
  }
  for (const name of graph.keys()) visit(name);
});

test("scoring, session, chart and presentation decisions stay independent of UI and storage", () => {
  const core = new Set(
    [
      "rules",
      "slides",
      "session",
      "performance",
      "results",
      "section",
      "timing",
      "chart",
      "arrangement",
      "recording",
      "light",
      "play-status",
    ].map((n) => n + ".ts"),
  );
  for (const name of core) {
    for (const dep of graph.get(name).runtime) {
      assert.ok(core.has(dep), name + " imports " + dep + " at runtime");
    }
  }
});
