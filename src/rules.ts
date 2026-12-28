// The chart, the scheduled light and a performer's input use song milliseconds.
export type Note = {
  time: number;
  lane: number;
  type: "Tap" | "Long";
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
  return notes.reduce((a, n) => a + (n.type === "Long" ? 2 : 1), 0);
}
export function auto(notes: Note[]): Input[] {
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
const freeStrays = 2;
// State belongs to a single performance. Only active holds and the current
// capture window are visited on an input edge.
function pass(notes: Note[]) {
  const hits: Hit[] = [],
    held = new Set<string>();
  const ns = notes.map((n, id) => ({
    n,
    id,
    end: n.time + n.duration,
    hit: false,
    done: false,
    on: false,
    since: 0,
    covered: 0,
    release: Number.NaN,
  }));
  type State = (typeof ns)[number];
  let cursor = 0,
    firstVisible = 0,
    consumed = 0,
    credited = 0;
  const holds = new Set<State>();
  const total = units(notes),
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
  return (log: Input[], now: number) => {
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
        for (let i = cursor; i < ns.length && ns[i].n.time <= at + 200; i++) {
          const s = ns[i];
          if (s.hit || !covers(s.n, lane)) continue;
          // An expired strike must not swallow a successful one.
          if (Math.abs(s.n.time - at) <= 120) {
            target = s;
            break;
          }
          target ??= s;
        }
        if (target) {
          const dt = at - target.n.time;
          head(target, at, grade(dt), dt, key);
        } else if (
          at >= first &&
          at <= last &&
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
        hits.sort(order);
        credited = combo = max = credit = 0;
        counts.fill(0);
      } else
        for (let i = 0; i < fresh.length; i++) hits[credited + i] = fresh[i];
    }
    for (; credited < hits.length; credited++) {
      const e = hits[credited];
      counts[e.g]++;
      combo = e.g < 2 ? combo + 1 : 0;
      max = Math.max(max, combo);
      credit += [4, 3, 2, 0][e.g];
    }
    const excess = Math.max(0, strays - freeStrays);
    return {
      strays,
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
  };
}
export type Result = ReturnType<ReturnType<typeof pass>>;
// The returned arrays are live views for rendering. A backward seek or a late
// hardware event replays the ordered log, preserving the same scoring rules.
export function createJudge(notes: Note[], initial: Input[] = []) {
  const events = [...initial].sort((a, b) => a.at - b.at);
  let run = pass(notes),
    last = -Infinity;
  return {
    add(event: Input) {
      let i = events.length;
      while (i > 0 && events[i - 1].at > event.at) i--;
      events.splice(i, 0, event);
      if (event.at <= last) {
        run = pass(notes);
        last = -Infinity;
      }
    },
    at(now: number) {
      if (now < last) run = pass(notes);
      last = now;
      return run(events, now);
    },
  };
}
export function score(notes: Note[], log: Input[], now: number) {
  return createJudge(notes, log).at(now);
}

// Reserve the late-capture window and maximum positive input offset at each cut.
export function excerpt(
  notes: Note[],
  start: number,
  end: number,
  solo: boolean,
) {
  return notes.filter(
    (n) =>
      (!solo || n.lane === 0) &&
      n.time >= start &&
      n.time + (n.duration || 0) + 400 < end,
  );
}
