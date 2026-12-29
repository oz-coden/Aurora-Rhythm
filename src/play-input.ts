import {
  Action,
  type ActionController,
  type ActionSource,
  defineActions,
  pointerCrossings,
  screenPoint,
  worldPoint,
  type Scene,
} from "@simpludify/runtime";
import { assigned, keyLabel, type Controls } from "./controls.ts";
import { $ } from "./ui.ts";
import { covers, keys } from "./rules.ts";
import type { PlaybackSession } from "./session.ts";

export const pad = defineActions({
  Space: Action.button(),
  KeyS: Action.button(),
  KeyD: Action.button(),
  KeyF: Action.button(),
  KeyJ: Action.button(),
  KeyK: Action.button(),
  KeyL: Action.button(),
  Escape: Action.button(),
});

// Interpolate in lane units. Both outer buttons play Space, so a jump to
// or from either one must not synthesize any of the six central keys.
const lanes = [0, 1, 2, 3, 4, 5, 6];
export function crossedLanes(
  pointerId: number,
  start: number,
  end: number,
  before: number,
  now: number,
) {
  if (start === end) return [];
  if (!start || !end || Math.abs(end - start) === 1)
    return [{ index: end, time: now }];
  const sample = (x: number, time: number) => ({
    pointerId,
    screen: screenPoint(x, 0),
    world: worldPoint(x, 0),
    time,
  });
  return pointerCrossings(
    sample(start, Math.min(before, now)),
    sample(end, now),
    { axis: "x", lines: lanes },
  );
}

export function bindPointers(
  scene: Scene,
  player: ActionController<typeof pad>,
  caps: HTMLElement[],
  signal: AbortSignal,
  current: () => PlaybackSession,
  timeAt: (seconds: number) => number,
) {
  const fingers = new Map<
    number,
    {
      source: ActionSource<typeof pad>;
      lockedUntil: number;
      stamp: number;
      key: (typeof pad)[keyof typeof pad];
    }
  >();
  // Pin a struck long note to its original key, even if a finger drifts.
  function holdUntil(session: PlaybackSession, lane: number, at: number) {
    const notes = session.result.ns;
    let low = 0,
      high = notes.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (notes[mid].n.time < at - 120) low = mid + 1;
      else high = mid;
    }
    for (let i = low; i < notes.length && notes[i].n.time <= at + 120; i++) {
      const { n, hit } = notes[i];
      if (!hit && covers(n, lane))
        return n.type === "Long" ? n.time + n.duration : -Infinity;
    }
    return -Infinity;
  }
  for (const b of caps) {
    const key = pad[b.dataset.key as keyof typeof pad];
    b.addEventListener(
      "pointerdown",
      (e) => {
        const session = current();
        if (
          !session.playing ||
          session.demo ||
          session.replay ||
          fingers.has(e.pointerId)
        )
          return;
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        const source = player.createSource(scene);
        const at = timeAt(e.timeStamp / 1000) - session.correction;
        const lockedUntil = holdUntil(session, keys[key.name], at);
        fingers.set(e.pointerId, {
          source,
          key,
          lockedUntil,
          stamp: e.timeStamp,
        });
        source.set(key, true, e.timeStamp / 1000);
      },
      { signal },
    );
    b.addEventListener(
      "pointermove",
      (e) => {
        const session = current();
        const finger = fingers.get(e.pointerId);
        if (!finger || !session.playing) return;
        const over = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest("button");
        if (!over || !caps.includes(over)) return;
        const at = timeAt(e.timeStamp / 1000) - session.correction;
        if (at < finger.lockedUntil) return;
        const next = pad[over.dataset.key as keyof typeof pad];
        const start = keys[finger.key.name],
          end = keys[next.name];
        if (start === end) {
          finger.stamp = e.timeStamp;
          return;
        }
        // A transfer after a hold must never backdate its release into the hold.
        const before = Number.isFinite(finger.lockedUntil)
          ? e.timeStamp
          : finger.stamp;
        for (const hit of crossedLanes(
          e.pointerId,
          start,
          end,
          before,
          e.timeStamp,
        )) {
          const stamp = hit.time ?? e.timeStamp;
          const key =
            hit.index === end
              ? next
              : pad[caps[hit.index].dataset.key as keyof typeof pad];
          const time = timeAt(stamp / 1000) - session.correction;
          finger.source.set(finger.key, false, stamp / 1000);
          finger.source.set(key, true, stamp / 1000);
          finger.key = key;
          finger.stamp = stamp;
          finger.lockedUntil = holdUntil(session, keys[key.name], time);
          if (time < finger.lockedUntil) break;
        }
      },
      { signal },
    );
    function release(e: PointerEvent) {
      const finger = fingers.get(e.pointerId);
      if (!finger) return;
      finger.source.set(finger.key, false, e.timeStamp / 1000);
      finger.source.dispose();
      fingers.delete(e.pointerId);
    }
    b.addEventListener("pointerup", release, { signal });
    b.addEventListener("pointercancel", release, { signal });
    b.addEventListener("lostpointercapture", release, { signal });
  }
  return function reset() {
    for (const { source } of fingers.values()) source.dispose();
    fingers.clear();
  };
}

export function applyControls(
  player: ActionController<typeof pad>,
  options: Controls,
  caps: HTMLElement[],
  element: HTMLElement,
) {
  const labels = options.codes.map(keyLabel);
  caps.forEach((cap, i) => {
    const lane = i === 7 ? 0 : i;
    cap.textContent = labels[lane];
    cap.title = options.codes[lane];
    cap.hidden = options.six && lane === 0;
    cap.classList.toggle("compact", labels[lane].length > 2);
  });
  for (const [i, k] of (
    ["Space", "KeyS", "KeyD", "KeyF", "KeyJ", "KeyK", "KeyL"] as const
  ).entries())
    player.rebind(pad[k], { keys: assigned(options, i) });
  document.body.classList.toggle("six", options.six);
  document.body.classList.toggle("seeThrough", options.alpha > 0);
  $("board").style.setProperty("--lane-fill", String(1 - options.alpha / 100));
  element.setAttribute(
    "aria-label",
    "演奏面。" +
      (options.six ? "中央6鍵" : labels[0] + " で両端を演奏") +
      "。Esc で一時停止。",
  );
}

export function readControls(
  player: ActionController<typeof pad>,
  session: PlaybackSession,
  timeAt: (seconds?: number) => number,
  solo: boolean,
  six: boolean,
) {
  let tapped = false;
  for (const edge of player.events) {
    const key = edge.action.name;
    if (key === "Escape") {
      if (edge.down) {
        return "interrupt";
      }
      continue;
    }
    if (
      session.demo ||
      session.replay ||
      (solo && keys[key] !== 0) ||
      (six && keys[key] === 0)
    )
      continue;
    if (session.input(key, edge.down, timeAt(edge.time)) && edge.down)
      tapped = true;
  }
  // A chord delivered in one update has a single attack.
  return tapped ? "tap" : "none";
}
