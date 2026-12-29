import { auto, createJudge, type Input, type Note } from "./rules.ts";
import { inputLimit, judgmentTail, type Take } from "./performance.ts";
import { segment, type Drill } from "./section.ts";

export type Request =
  | { kind: "manual"; quickFinish?: boolean }
  | { kind: "demo" }
  | { kind: "replay"; take: Take; cinema: boolean }
  | { kind: "editor"; from: number; to: number }
  | { kind: "focus"; center: number; automatic: boolean }
  | { kind: "practice"; plan: Drill };

export function selection(notes: Note[], duration: number, request: Request) {
  switch (request.kind) {
    case "editor":
      return segment(notes, duration, request.from, request.to, false);
    case "focus":
      return segment(
        notes,
        duration,
        Math.max(0, request.center - 1800),
        Math.min(duration, request.center + 1800),
      );
    case "practice":
      return segment(notes, duration, request.plan.from, request.plan.to);
    default:
      return { chosen: notes, start: 0, stop: duration };
  }
}

type Section = NonNullable<ReturnType<typeof selection>>;

// One instance per attempt. UI redraws only read result, never advance the
// judge. A cancelled or completed attempt cannot accept another input.
export class PlaybackSession {
  private phase: "idle" | "preparing" | "playing" | "paused" | "ended" = "idle";
  private readonly judge;
  private readonly tape: Input[] = [];
  skipped = false;
  readonly demo: boolean;
  readonly replay: boolean;
  readonly training: boolean;
  readonly drill?: Drill;
  readonly request?: Request;
  private reheld?: Set<string>;
  private countdown = 0;
  readonly fromEditor: boolean;
  readonly correction: number;
  readonly start: number;
  readonly end: number;
  readonly stop: number;
  private readonly recordable: boolean;
  private position: number;
  private frame;

  constructor(section: Section, request?: Request, offset = 0) {
    this.demo =
      request?.kind === "demo" ||
      (request?.kind === "focus" && request.automatic);
    this.replay = request?.kind === "replay";
    this.fromEditor = request?.kind === "editor";
    this.drill = request?.kind === "practice" ? request.plan : undefined;
    this.request = request;
    this.training =
      !!this.drill || this.fromEditor || request?.kind === "focus";
    this.recordable = request?.kind === "manual";
    this.start = section.start;
    // End manual play after the last playable tail. A hold may outlast
    // later taps, and the full judgment window still follows the audio.
    this.stop = section.stop;
    if (request?.kind === "manual" && request.quickFinish && section.chosen.length) {
      const last = section.chosen.reduce((t, n) => Math.max(t, n.time + n.duration), 0);
      this.stop = Math.min(section.stop, last + 300);
    }
    this.end = this.stop + judgmentTail;
    this.correction =
      this.demo || this.replay ? 0 : offset * (this.drill?.rate ?? 1);
    this.judge = createJudge(
      section.chosen,
      request?.kind === "replay"
        ? request.take.events
        : this.demo
          ? auto(section.chosen)
          : [],
    );
    this.position = -Infinity;
    this.frame = this.judge.at(-2000);
    if (request) this.phase = "preparing";
  }

  get busy() {
    return this.phase === "preparing";
  }
  get playing() {
    return this.phase === "playing";
  }
  get paused() {
    return this.phase === "paused";
  }
  get retrySection() {
    return this.training && !this.fromEditor && !this.demo
      ? this.request
      : undefined;
  }
  get resumeIn() {
    return this.countdown;
  }
  get resumeAt() {
    return Math.max(this.start, this.position);
  }
  pause() {
    if (!this.playing) return false;
    this.phase = "paused";
    return true;
  }
  resume(seek?: number) {
    if (!this.paused) return false;
    if (seek !== undefined) {
      if (this.request?.kind !== "demo" || !Number.isFinite(seek)) return false;
      if (seek > this.resumeAt + 1) this.skipped = true;
      this.position = Math.max(this.start, Math.min(this.stop, seek));
      this.frame = this.judge.at(this.position);
    }
    if (!this.demo && !this.replay) {
      if (this.position >= this.start || this.frame.held.size)
        this.reheld = new Set();
      else this.position = -Infinity;
    }
    this.phase = "playing";
    return true;
  }
  // The lead-in runs on the audio clock while the chart stays frozen.
  // Re-gripping a hold must not create a second head or a stray press.
  private readyAt(time: number) {
    if (!this.reheld) return true;
    if (time < this.position) {
      this.countdown = (this.position - time) / (this.drill?.rate ?? 1);
      return false;
    }
    const reheld = this.reheld;
    this.reheld = undefined;
    this.countdown = 0;
    for (const key of this.frame.held) {
      if (!reheld.has(key)) this.record(key, false, this.position);
    }
    return true;
  }
  get ends() {
    return this.phase === "ended";
  }
  get result() {
    return this.frame;
  }
  get time() {
    return this.position;
  }
  begin() {
    if (!this.busy) return false;
    this.phase = "playing";
    return true;
  }
  cancel() {
    this.phase = "idle";
  }
  input(key: string, down: boolean, time: number) {
    if (!this.playing || this.demo || this.replay) return false;
    if (!this.readyAt(time)) {
      if (down) this.reheld!.add(key);
      else this.reheld!.delete(key);
      return false;
    }
    return this.record(key, down, time);
  }
  private record(key: string, down: boolean, time: number) {
    const at = time - this.correction;
    if (at < this.start - 200 || at >= this.end) return false;
    const event = { key, at, down };
    if (this.recordable && this.tape.length <= inputLimit)
      this.tape.push(event);
    this.judge.add(event);
    return true;
  }
  advance(time: number) {
    if (!this.playing || !this.readyAt(time)) return;
    this.position = Math.min(this.end, Math.max(this.position, time));
    this.frame = this.judge.at(this.position - this.correction);
    if (this.position < this.end) return;
    this.phase = "ended";
    if (this.recordable) return { events: this.tape, result: this.frame };
  }
}
