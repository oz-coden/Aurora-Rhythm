import type { Scene } from "@simpludify/runtime";
import type { Chart } from "./rules.ts";
import type { Controls } from "./controls.ts";
import type { PlaybackSession } from "./session.ts";
import type { TimelineMap } from "./timing.ts";
import { $, clock, set } from "./ui.ts";
import { scoreDisplay, judgmentDisplay } from "./hud.ts";
import { auroraPower, performanceLights } from "./light.ts";
import { Sky, scheduled, type Pulse } from "./sky.ts";
import { highway } from "./board.ts";

export function playStage(
  options: Controls,
  prefs: { readonly effects: boolean; readonly calm: boolean },
  initial: Chart,
) {
  let draw: ReturnType<typeof highway>;
  const sky = new Sky($("sky"));
  const renderScore = scoreDisplay();

  let lighting = performanceLights(initial, []);
  let previousTick = 0;
  let previewStart: number | undefined;
  function prepare(next: ReturnType<typeof performanceLights>) {
    lighting = next;
  }
  function previewPulses(now: number, index: number): Pulse[] {
    if (index < 0 || previewStart === undefined || !prefs.effects) return [];
    const age = now - previewStart;
    if (age <= 1600)
      return [{ cue: lighting.chart.auroraCues[index], age, grade: 0 }];
    previewStart = undefined;
    return [];
  }

  function power(s: PlaybackSession) {
    return options.appearance.reactive &&
      prefs.effects &&
      !prefs.calm &&
      !s.fromEditor
      ? auroraPower(s.result, s.ends)
      : 0;
  }
  function idleFrame(
    session: PlaybackSession,
    index: number,
    viewTime: number,
  ) {
    if (prefs.calm || document.querySelector("dialog[open]")) return;
    const now = performance.now();
    if (now - previousTick <= (previewStart !== undefined ? 35 : 86)) return;
    previousTick = now;
    const tint = lighting.tintAt(
      index >= 0
        ? lighting.chart.auroraCues[index].time + 800
        : session.ends
          ? session.end
          : viewTime,
    );
    sky.paint(
      now * 0.55,
      tint,
      previewPulses(now, index),
      false,
      false,
      session.ends ? power(session) : 0,
    );
  }

  function paint(
    session: PlaybackSession,
    time: number,
    {
      still,
      map,
      solo,
      index,
      stones,
    }: {
      still: boolean;
      map: TimelineMap;
      solo: boolean;
      index: number;
      stones: HTMLElement[];
    },
  ) {
    const { chart, tintAt, cueByTime } = lighting;
    const cues = chart.auroraCues,
      duration = chart.chartEndTime,
      edit = index >= 0;
    const chartMs = time;
    const r = session.result;
    const tint = tintAt(still && edit ? cues[index].time + 800 : chartMs);
    document.documentElement.style.setProperty("--hot", tint);
    const pulses = still
      ? previewPulses(performance.now(), index)
      : scheduled(chart.background, chartMs);
    if (!still && options.six && prefs.effects) {
      for (const c of cues) {
        const age = chartMs - c.time;
        if (age < 0) break;
        if (age <= 1600) pulses.push({ cue: c, age, grade: 0 });
      }
    }
    if (!still && prefs.effects)
      for (let i = r.hits.length - 1; i >= 0; i--) {
        const hit = r.hits[i];
        const age = time - session.correction - hit.at;
        if (age > 1600) break;
        if (
          age < 0 ||
          hit.g === 3 ||
          hit.part !== "head" ||
          r.ns[hit.id].n.lane !== 0
        )
          continue;
        const c = cueByTime.get(r.ns[hit.id].n.time);
        if (c) pulses.push({ cue: c, age, grade: hit.g });
      }
    sky.paint(
      still ? performance.now() * 0.55 : chartMs,
      tint,
      pulses,
      prefs.calm,
      still || session.ends,
      still || edit ? 0 : power(session),
    );
    draw(r, chartMs, tint, solo, prefs.calm, map, options);
    renderScore(session, cues, stones, edit);
    const at = still
      ? edit
        ? cues[index].time
        : 0
      : Math.min(duration, Math.max(session.start, time));
    $("needle").style.left = (at / duration) * 100 + "%";
    set("position", clock(at));
    if (session.replay) set("cinemaTime", clock(at) + " / " + clock(duration));
    judgmentDisplay(session, time, still);
  }
  return {
    attach(scene: Scene, caps: HTMLElement[]) {
      draw = highway(scene, caps);
    },
    resize: () => sky.resize(),
    prepare,
    paint,
    idleFrame,
    get tintAt() {
      return lighting.tintAt;
    },
    preview() {
      previewStart = prefs.effects ? performance.now() : undefined;
    },
    clearPreview() {
      previewStart = undefined;
    },
  };
}
