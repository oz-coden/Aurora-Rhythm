import {
  Action,
  type ActionController,
  type ActionSource,
  defineActions,
  type Scene,
} from "@simpludify/web";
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
        // Touch delivery may combine movements across several keys. Reconstruct
        // only crossed central lanes, never the two mirrored Space buttons.
        const steps = start && end ? Math.abs(end - start) : 1;
        // A transfer after a hold must never backdate its release into the hold.
        const before = Number.isFinite(finger.lockedUntil)
          ? e.timeStamp
          : finger.stamp;
        for (let i = 1; i <= steps; i++) {
          const stamp = before + ((e.timeStamp - before) * i) / steps;
          const key =
            i === steps
              ? next
              : pad[
                  caps[start + Math.sign(end - start) * i].dataset
                    .key as keyof typeof pad
                ];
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
