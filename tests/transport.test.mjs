import assert from "node:assert/strict";
import test from "node:test";
import { TimeMapping } from "@simpludify/runtime";
import { Transport } from "../src/transport.ts";

function demo(songOffset = 0, end = 10000) {
  const voices = [];
  const audio = {
    state: "running",
    async unlock() {
      return true;
    },
    play(_, options) {
      const voice = {
        options,
        state: "playing",
        position: options.offset,
        pause() {
          this.state = "paused";
        },
        stop() {
          this.state = "stopped";
        },
        seek(seconds) {
          assert.equal(this.state, "paused");
          this.position = seconds;
        },
        resume() {
          this.state = "playing";
          this.timeline = new TimeMapping({
            sourceTime: 20,
            localTime: this.position,
          });
        },
      };
      voice.resume();
      voice.scheduled = Promise.resolve(voice.timeline);
      voices.push(voice);
      return voice;
    },
  };
  const transport = new Transport({ audio, engine: { scene: {} } }, "", 1);
  transport.select({
    value: { duration: 10 },
    ready: Promise.resolve(),
    status: "ready",
  });
  transport.songOffset = songOffset;
  const play = (from, lead = 0) => transport.play(from, end, lead, 1, "demo");
  return { transport, audio, voices, play };
}

test("a full demo seeks on one voice and refreshes the mapping through the judgment tail", async () => {
  const { transport, voices, play } = demo(250);
  await play(0, 1650);
  const voice = voices[0];
  assert.equal(voice.options.endAt, 10);
  assert.equal(voice.options.duration, undefined);
  for (const target of [8000, 500, 9000, 0, 4000]) {
    voice.position += 0.3;
    transport.pause();
    assert.equal(voice.state, "paused");
    assert.ok(await play(target));
    assert.equal(voices.length, 1);
    assert.equal(voice.position, (target + 250) / 1000);
    assert.equal(transport.time(20), target);
  }
  voice.state = "ended";
  voice.timeline = undefined;
  assert.equal(transport.time(26), 10000);
  transport.pause();
  assert.ok(await play(500));
  assert.equal(voices.length, 2);
});

test("count-in and silent padding schedule the requested interval", async () => {
  const { transport, voices, play } = demo(-500, 11500);
  await play(0, 1650);
  transport.pause();
  assert.equal(voices[0].state, "stopped");
  await play(5000);
  assert.equal(voices[1].options.delay, 0);
  voices[1].position = 6;
  transport.pause();
  await play(100);
  assert.equal(voices[2].options.delay, 0.4);
  voices[2].position = 1;
  transport.pause();
  await play(11000);
  assert.equal(voices[3].options.volume, 0);
  assert.equal(voices[3].options.endAt, 0.05);
});

test("trimmed demos keep one offset-adjusted endpoint across repeated seeks", async () => {
  const { transport, voices, play } = demo(250, 8000);
  await play(2000, 1650);
  const voice = voices[0];
  assert.equal(voice.options.offset, 2.25);
  assert.equal(voice.options.endAt, 8.25);
  assert.equal(voice.options.duration, undefined);
  voice.position = 3;
  for (const target of [500, 7900, 0, 4000]) {
    transport.pause();
    assert.ok(await play(target));
    assert.equal(voices.length, 1);
    assert.equal(voice.position, (target + 250) / 1000);
    assert.equal(transport.time(20), target);
  }
});

test("a new demo endpoint or alignment replaces the paused voice", async () => {
  const { transport, voices, play } = demo(0, 8000);
  await play(2000);
  for (const [until, shift] of [[9000, 0], [7000, 0], [7000, -250]]) {
    const previous = voices.at(-1);
    previous.position = 3;
    transport.pause();
    transport.songOffset = shift;
    assert.ok(await transport.play(500, until, 0, 1, "demo"));
    assert.equal(previous.state, "stopped");
    assert.equal(voices.at(-1).options.endAt, (until + shift) / 1000);
  }
  assert.equal(voices.length, 4);
});

test("an old seek cannot restart the demo after cancellation during unlock", async () => {
  const { transport, voices, audio, play } = demo();
  await play(0);
  voices[0].position = 1;
  transport.pause();
  const pending = Promise.withResolvers();
  audio.unlock = () => pending.promise;
  const result = play(500);
  transport.stop();
  pending.resolve(true);
  assert.equal(await result, false);
  assert.equal(voices[0].state, "stopped");
  assert.equal(voices.length, 1);
});
