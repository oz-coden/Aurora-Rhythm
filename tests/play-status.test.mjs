import assert from "node:assert/strict";
import test from "node:test";
import { playStatus, playingHint, resultHint } from "../src/play-status.ts";
import { performanceLights } from "../src/light.ts";
import { emptyChart } from "../src/chart.ts";
import { PlaybackSession } from "../src/session.ts";

const notes = [
  { time: 500, lane: 0, color: "#ffffff", width: 1, duration: 0, type: "Tap" },
  { time: 1200, lane: 1, color: "#ffffff", width: 1, duration: 0, type: "Tap" },
];
const attempt = (request) =>
  new PlaybackSession({ chosen: notes, start: 0, stop: 2000 }, request);
const view = (session, extra = {}) =>
  playStatus({
    session,
    ready: true,
    edit: false,
    level: "full",
    six: false,
    count: 2,
    ...extra,
  });

test("start, interruption and retry controls follow the session lifecycle", () => {
  const s = attempt({ kind: "manual" });
  assert.equal(view(s).playLabel, "準備中…");
  assert.equal(view(s).canPlay, false);
  s.begin();
  assert.equal(view(s).canPlay, true);
  assert.equal(view(s).canDemo, false);
  assert.equal(view(s).playLabel, "一時停止");
  s.advance(s.end);
  assert.equal(view(s).showResults, true);
  assert.equal(view(s).playLabel, "もう一度");
  assert.equal(view(s, { edit: true }).showResults, false);
  assert.equal(view(s, { count: 0 }).canPlay, false);
});

test("demo, replay and light editor keep distinct status and result visibility", () => {
  const s = attempt({ kind: "demo" });
  s.begin();
  assert.equal(view(s).modeText, "AUTOPLAY");
  assert.equal(view(s, { edit: true }).modeText, "LIGHT EDITOR");
  s.advance(s.end);
  assert.equal(view(s).showResults, false);
  const replay = attempt({
    kind: "replay",
    take: { events: [] },
    cinema: true,
  });
  replay.begin();
  assert.equal(view(replay).modeText, "REPLAY");
  assert.equal(view(replay).demoLabel, "再生中");
});

test("loop feedback uses real milliseconds and points to the missed note", () => {
  const plan = {
    from: 0,
    to: 2000,
    rate: 0.5,
    pass: 2,
    loop: true,
    previous: 900000,
  };
  const s = attempt({ kind: "practice", plan });
  s.begin();
  assert.match(view(s).modeText, /0\.50×.*↻ 2/);
  assert.match(playingHint(s), /900,000/);
  s.input("Space", true, 510);
  s.advance(s.end);
  assert.equal(resultHint(s).weak, 1200);
  assert.match(resultHint(s).message, /20 ms 遅め/);
});

test("performance colors follow the selected cues without mutating authored notes", () => {
  const chart = emptyChart("lights.wav", 120, 2000);
  const cue = { time: 500, color: "#123456", shape: "rain", strength: 50 };
  chart.auroraCues = [cue];
  const lit = performanceLights(chart, notes);
  assert.equal(lit.notes[0].color, cue.color);
  assert.equal(lit.cueByTime.get(500), cue);
  assert.equal(lit.notes[1], notes[1]);
  assert.equal(notes[0].color, "#ffffff");
});
