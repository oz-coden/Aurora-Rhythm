// The chart, the scheduled light and a performer's input use song milliseconds.
import { expandSlides, pathStep, type Step } from "./slides.ts";
export type Note = {
  [pathStep]?: Step;
  endLane?: number;
  time: number;
  lane: number;
  type: "Tap" | "Long" | "Slide";
  width: number;
  duration: number;
  color: string;
  requireRelease?: boolean;
  nextBgColor?: string;
};
export type Cue = {
  time: number;
  color: string;
  shape: "arch" | "bloom" | "rain";
  strength: number;
};
export type TimingPoint = {
  time: number;
  bpm: number;
  speedMultiplier: number;
};
export type BackgroundPoint = {
  time: number;
  color: string;
  fade: number;
  shape?: Cue["shape"];
  strength?: number;
};
export type Layout = { notes: Note[]; auroraCues: Cue[] };
export type Chart = {
  formatVersion: 2;
  metadata: { title: string; baseBpm: number; targetAudio?: string };
  timingPoints: TimingPoint[];
  notes: Note[];
  chartEndTime: number;
  auroraCues: Cue[];
  background?: BackgroundPoint[];
  veryHard?: Layout;
};
export type Input = { at: number; key: string; down: boolean };
export const keys: Record<string, number> = {
  Space: 0,
  ShiftLeft: 0,
  ShiftRight: 0,
  KeyS: 1,
  KeyD: 2,
  KeyF: 3,
  KeyJ: 4,
  KeyK: 5,
  KeyL: 6,
};
export const label = ["AURORA", "GREAT", "GOOD", "MISS"];
export function grade(dt: number) {
  const a = Math.abs(dt);
  return a <= 40 ? 0 : a <= 80 ? 1 : a <= 120 ? 2 : 3;
}
// A moving finger crosses the near edge of a lane before reaching its center.
// Preserve the measured delta for feedback and replay; only ease the grade.
function headGrade(n: Note, dt: number, legacy: boolean) {
  const step = n[pathStep];
  if (legacy || !step) return grade(dt);
  const early = n.time > step.from ? 80 : 0;
  const error = dt < 0 ? -dt - early : dt;
  return error <= 80 ? 0 : error <= 140 ? 1 : error <= 200 ? 2 : 3;
}
export function covers(n: Note, l: number) {
  return (
    l >= 0 &&
    l < 7 &&
    (n.lane === 0
      ? l < n.width || l >= 8 - n.width
      : l >= n.lane && l < n.lane + n.width)
  );
}
export function units(notes: Note[]) {
  return expandSlides(notes).reduce(
    (a, n) => a + (n.type === "Long" ? 2 : 1),
    0,
  );
}
export function auto(notes: Note[]): Input[] {
  notes = expandSlides(notes);
  // Release a tap before the next strike even during fast repetitions.
  const events: Input[] = [];
  const lastTap = new Map<string, Input>();
  for (const n of notes) {
    const key = Object.keys(keys).find((k) => keys[k] === n.lane)!;
    const prev = lastTap.get(key);
    if (prev) prev.at = Math.min(prev.at, n.time);
    const up = { key, at: n.time + (n.duration || 88), down: false };
    events.push({ key, at: n.time, down: true }, up);
    if (!n.duration) lastTap.set(key, up);
    else lastTap.delete(key);
  }
  return events.sort((a, b) => a.at - b.at);
}
export type Hit = {
  id: number;
  at: number;
  g: number;
  part: "head" | "hold";
  key?: string;
  dt?: number;
  ratio?: number;
};

// State belongs to a single performance. Only active holds and the current
// capture window are visited on an input edge.
export type Judging = 1 | 2 | 3;
export const currentJudging: Judging = 3;
function pass(notes: Note[], judging: Judging = currentJudging) {
  const legacy = judging === 1;
  const penalize = judging < 3;
  notes = expandSlides(notes);
  const hits: Hit[] = [],
    held = new Set<string>();
  const state = (n: Note, id: number) => ({
    n,
    id,
    end: n.time + n.duration,
    hit: false,
    headGrade: -1,
    done: false,
    on: false,
    since: 0,
    covered: 0,
    release: Number.NaN,
  });
  const ns = notes.map(state);
  type State = (typeof ns)[number];
  let cursor = 0,
    firstVisible = 0,
    consumed = 0,
    credited = 0;
  const holds = new Set<State>();
  const total = units(notes),
    freeStrays = legacy ? 2 : Math.max(2, Math.ceil(total / 25)),
    counts = [0, 0, 0, 0];
  // Only unmatched logical presses inside the playable interval count.
  // Holds may transfer across their width without generating a new head.
  let strays = 0,
    lastStray = -Infinity;
  const first = (notes[0]?.time ?? Infinity) - 200;
  const last = ns.reduce((t, s) => Math.max(t, s.end + 200), -Infinity);
  let combo = 0,
    max = 0,
    credit = 0;
  // Keep two recent boundaries. Only active holds and heads in the early
  // capture window can have mutable state crossing a boundary.
  let furthest = -1;
  function checkpoint(at: number) {
    const pending = new Set(holds);
    for (let i = cursor; i <= furthest; i++) if (ns[i].hit) pending.add(ns[i]);
    const saved = Array.from(pending, (s) => ({ ...s }));
    const active = Array.from(holds, (s) => s.id);
    const pressed = [...held];
    const totals = [...counts];
    const pos = { cursor, firstVisible, consumed, credited, furthest };
    const stats = { strays, lastStray, combo, max, credit };
    return {
      at,
      restore() {
        for (let i = pos.cursor; i <= furthest; i++) ns[i] = state(notes[i], i);
        for (const s of saved) ns[s.id] = { ...s };
        holds.clear();
        for (const id of active) holds.add(ns[id]);
        held.clear();
        for (const key of pressed) held.add(key);
        ({ cursor, firstVisible, consumed, credited, furthest } = pos);
        ({ strays, lastStray, combo, max, credit } = stats);
        hits.length = credited;
        counts.splice(0, counts.length, ...totals);
      },
    };
  }
  const checkpoints: ReturnType<typeof checkpoint>[] = [];
  function rewind(before: number) {
    while (checkpoints.length && checkpoints.at(-1)!.at >= before)
      checkpoints.pop();
    const point = checkpoints.at(-1);
    point?.restore();
    return point?.at;
  }
  function lit(s: State) {
    return [...held].some((k) => covers(s.n, keys[k]));
  }
  function stop(s: State, t: number) {
    const margin = Math.min(120, s.n.duration / 4);
    s.covered += Math.max(
      0,
      Math.min(t, s.end - margin) - Math.max(s.since, s.n.time + margin),
    );
    s.on = false;
    s.release = t;
  }
  function head(s: State, t: number, g: number, dt?: number, key?: string) {
    hits.push({ id: s.id, at: t, g, part: "head", dt, key });
    furthest = Math.max(furthest, s.id);
    s.headGrade = g;
    s.hit = true;
    s.done = s.n.type === "Tap";
    if (!s.done) holds.add(s);
  }
  function close(s: State, t: number) {
    if (s.done) return;
    if (!s.hit) head(s, s.n.time + 200, 3);
    if (s.done) return;
    const down = s.on;
    if (down) stop(s, t);
    const core = s.n.duration - 2 * Math.min(120, s.n.duration / 4);
    const ratio = Math.min(1, s.covered / core);
    const body =
      ratio >= 0.999999 ? 0 : ratio >= 0.9 ? 1 : ratio >= 0.75 ? 2 : 3;
    const released = Number.isFinite(s.release) && !down;
    const tail = s.n.requireRelease
      ? released
        ? grade(s.release - s.end)
        : 3
      : down || (released && s.release >= s.end - 120)
        ? 0
        : 3;
    hits.push({
      id: s.id,
      at: t,
      g: Math.max(body, tail),
      part: "hold",
      ratio,
    });
    s.done = true;
    holds.delete(s);
  }
  function advance(t: number) {
    while (cursor < ns.length && t > ns[cursor].n.time + 200) {
      const s = ns[cursor++];
      if (!s.hit) head(s, s.n.time + 200, 3);
    }
    for (const s of holds) {
      if (!s.n.requireRelease && t >= s.end) close(s, s.end);
      else if (s.n.requireRelease && t > s.end + 200) close(s, s.end + 200);
    }
  }
  function run(log: Input[], now: number) {
    while (consumed < log.length && log[consumed].at <= now) {
      const { key, at, down } = log[consumed++];
      if (!Object.hasOwn(keys, key) || held.has(key) === down) continue;
      advance(at);
      const lane = keys[key];
      if (down) {
        const alias = Array.from(held).some((k) => keys[k] === lane);
        held.add(key);
        if (alias) continue;
        let target: State | undefined;
        // Only count unmatched presses near a playable head. Include heads
        // already hit so observations don't depend on simultaneous key order.
        let active = false;
        for (
          let i = cursor;
          i < ns.length && ns[i].n.time <= at + (legacy ? 200 : 280);
          i++
        ) {
          const s = ns[i];
          const dt = at - s.n.time;
          if (!penalize && headGrade(s.n, dt, false) < 3) active = true;
          if (s.hit || !covers(s.n, lane)) continue;
          // Early presses outside the successful window leave a retry.
          if (!legacy && dt < 0 && headGrade(s.n, dt, false) === 3) continue;
          if (headGrade(s.n, dt, legacy) < 3) {
            target = s;
            break;
          }
          target ??= s;
        }
        if (target) {
          const dt = at - target.n.time;
          head(target, at, headGrade(target.n, dt, legacy), dt, key);
        } else if (
          (penalize ? at >= first && at <= last : active) &&
          !Array.from(holds).some((s) => at <= s.end && covers(s.n, lane))
        ) {
          strays++;
          lastStray = at;
        }
        for (const s of holds) {
          if (
            !s.done &&
            s.hit &&
            !s.on &&
            at < s.end &&
            covers(s.n, lane) &&
            (at >= s.n.time || (s === target && grade(at - s.n.time) < 3))
          ) {
            s.on = true;
            s.since = at;
          }
        }
      } else {
        held.delete(key);
        for (const s of holds)
          if (s.on && !lit(s)) {
            stop(s, at);
            if (s.n.requireRelease && at >= s.end - 120) close(s, at);
          }
      }
    }
    advance(now);
    while (firstVisible < ns.length && ns[firstVisible].done) firstVisible++;
    const order = (a: Hit, b: Hit) => a.at - b.at || a.id - b.id;
    if (hits.length > credited) {
      // Several deadlines can expire in the same video frame. Process them
      // chronologically, with chart order as the tie-breaker.
      const fresh = hits.slice(credited).sort(order);
      if (credited && order(hits[credited - 1], fresh[0]) > 0) {
        // A reordered prefix no longer belongs to the saved counters.
        checkpoints.length = 0;
        hits.sort(order);
        credited = combo = max = credit = 0;
        counts.fill(0);
      } else
        for (let i = 0; i < fresh.length; i++) hits[credited + i] = fresh[i];
    }
    for (; credited < hits.length; credited++) {
      const e = hits[credited];
      counts[e.g]++;
      combo = e.g < (penalize ? 2 : 3) ? combo + 1 : 0;
      max = Math.max(max, combo);
      credit += [4, 3, 2, 0][e.g];
    }
    const excess = penalize ? Math.max(0, strays - freeStrays) : 0;
    return {
      strays,
      judging,
      freeStrays,
      excess,
      lastStray,
      hits,
      firstVisible,
      ns,
      counts,
      held,
      max,
      combo,
      total,
      basePoints: total ? Math.round((credit * 250000) / total) : 0,
      points: total ? Math.round((credit * 250000) / (total + excess)) : 0,
    };
  }
  function mark(at: number) {
    if (at - (checkpoints.at(-1)?.at ?? -Infinity) < 250) return;
    checkpoints.push(checkpoint(at));
    if (checkpoints.length > 2) checkpoints.shift();
  }
  return { run, rewind, mark };
}
export type Result = ReturnType<ReturnType<typeof pass>["run"]>;
// The returned arrays are live views for rendering. A backward seek or a late
// hardware event replays the ordered log, preserving the same scoring rules.
export function createJudge(
  notes: Note[],
  initial: Input[] = [],
  judging: Judging = currentJudging,
) {
  const events = [...initial].sort((a, b) => a.at - b.at);
  let run = pass(notes, judging),
    last = -Infinity,
    dirty = Infinity;
  return {
    add(event: Input) {
      let i = events.length;
      while (i > 0 && events[i - 1].at > event.at) i--;
      events.splice(i, 0, event);
      if (event.at <= last) dirty = Math.min(dirty, event.at);
    },
    at(now: number) {
      if (now < last || dirty !== Infinity) {
        const restored = run.rewind(Math.min(now, dirty));
        if (restored === undefined) run = pass(notes, judging);
        last = restored ?? -Infinity;
        dirty = Infinity;
      }
      // A first seek far into the track should also support a nearby retry.
      if (now - last > 500 && now > 250) {
        run.run(events, now - 250);
        run.mark(now - 250);
      }
      last = now;
      const result = run.run(events, now);
      run.mark(now);
      return result;
    },
  };
}
export function score(
  notes: Note[],
  log: Input[],
  now: number,
  judging: Judging = currentJudging,
) {
  return pass(notes, judging).run(
    [...log].sort((a, b) => a.at - b.at),
    now,
  );
}
