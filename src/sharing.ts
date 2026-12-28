import { serializeChart } from "./chart.ts";
import type { Chart, Layout } from "./rules.ts";

export type Recording = { durationMs: number; sha256: string };

export function compareAudio(chart: Chart, audio: Recording) {
  const { audioDurationMs, audioSha256 } = chart.metadata;
  const delta =
    audioDurationMs === undefined
      ? undefined
      : audio.durationMs - audioDurationMs;
  const mismatch = audioSha256 !== undefined && audioSha256 !== audio.sha256;
  const differentLength = delta !== undefined && Math.abs(delta) > 100;
  const status =
    audioSha256 === undefined
      ? "ハッシュなし・同一性は未確認"
      : mismatch
        ? "音源のハッシュが異なります"
        : "音源のハッシュが一致";
  const length =
    delta === undefined
      ? ""
      : "　長さの差 " + (delta > 0 ? "+" : "") + delta + " ms";
  return { warning: mismatch || differentLength, message: status + length };
}

// Imported files can have arbitrary extensions, even inside notes and cues.
// Construct a fresh public document rather than removing known private fields.
function publicLayout(layout: Layout): Layout {
  return {
    notes: layout.notes.map(
      ({
        time,
        lane,
        type,
        width,
        duration,
        color,
        endLane,
        requireRelease,
        nextBgColor,
      }) => ({
        time,
        lane,
        type,
        width,
        duration,
        color,
        endLane: type === "Slide" ? endLane : undefined,
        requireRelease,
        nextBgColor,
      }),
    ),
    auroraCues: layout.auroraCues.map(({ time, color, shape, strength }) => ({
      time,
      color,
      shape,
      strength,
    })),
  };
}

export function sharedChart(
  chart: Chart,
  audio: Recording,
  title: string,
  includeHash: boolean,
) {
  title = title.trim();
  if (!title || title.length > 160)
    throw Error("共有用の曲名を1～160文字で指定してください。");
  const {
    artist,
    author,
    chartVersion,
    baseBpm,
    audioDurationMs,
    audioSha256,
  } = chart.metadata;
  // Re-sharing with a different local pressing must not change the author's reference.
  const reference = audioSha256 ?? audio.sha256;
  const length = audioDurationMs ?? audio.durationMs;
  return serializeChart({
    formatVersion: 2,
    metadata: {
      title,
      artist,
      author,
      chartVersion,
      baseBpm,
      audioDurationMs: length,
      audioSha256: includeHash ? reference : undefined,
    },
    chartEndTime: chart.chartEndTime,
    timingPoints: chart.timingPoints.map(({ time, bpm, speedMultiplier }) => ({
      time,
      bpm,
      speedMultiplier,
    })),
    background: chart.background?.map(
      ({ time, color, fade, shape, strength }) => ({
        time,
        color,
        fade,
        shape,
        strength,
      }),
    ),
    ...publicLayout(chart),
    veryHard: chart.veryHard && publicLayout(chart.veryHard),
  });
}
