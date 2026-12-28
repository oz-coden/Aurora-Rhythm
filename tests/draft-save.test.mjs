import test from "node:test";
import assert from "node:assert/strict";
import { emptyChart } from "../src/chart.ts";
import { draftSave } from "../src/draft-save.ts";

const song = {
  key: "local",
  name: "local.wav",
  chart: emptyChart("local.wav", 120, 6000),
};

function fixture() {
  const writes = [],
    messages = [];
  const state = draftSave(
    (draft) => {
      const pending = Promise.withResolvers();
      writes.push({ draft, ...pending });
      return pending.promise;
    },
    (message) => messages.push(message),
  );
  return { state, writes, messages };
}

test("only the newest edit can mark a draft saved", async () => {
  const { state, writes, messages } = fixture();
  const first = state.changed(song),
    second = state.changed(song);
  assert.equal(writes[0].draft.id, writes[1].draft.id);
  writes[1].reject(new Error("quota"));
  await second;
  writes[0].resolve();
  await first;
  assert.equal(state.unsaved, true);
  assert.match(messages.at(-1), /自動保存不可/);
  state.exported();
  assert.equal(state.unsaved, false);
});

test("switching tracks detaches a pending write and gives the next edit its own id", async () => {
  const { state, writes, messages } = fixture();
  const first = state.changed(song);
  state.reset();
  const next = state.changed(song);
  assert.notEqual(writes[0].draft.id, writes[1].draft.id);
  writes[1].resolve();
  await next;
  writes[0].reject(new Error("old write"));
  await first;
  assert.equal(state.unsaved, false);
  assert.equal(messages.at(-1), "自動保存済み");
  state.removed(writes[0].draft.id);
  assert.equal(state.unsaved, false);
  state.removed(writes[1].draft.id);
  assert.equal(state.unsaved, true);
});

test("a pending completion cannot restore the saved indicator after deletion", async () => {
  const { state, writes, messages } = fixture();
  const pending = state.changed(song);
  state.removed(writes[0].draft.id);
  writes[0].resolve();
  await pending;
  assert.equal(state.unsaved, true);
  assert.equal(messages.at(-1), "未保存");
});
