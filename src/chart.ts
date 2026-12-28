import { expandSlides } from "./slides.ts";
import {
  covers,
  type BackgroundPoint,
  type Chart,
  type Cue,
  type Note,
  type TimingPoint,
} from "./rules.ts";
import { forms, first } from "./light.ts";

export const maxSongOffset = 2000;
export const maxDuration = 600_000;
export const maxBytes = 4 * 1024 * 1024;
export const maxNotes = 12_000;
export const lanes = ["Space", "S", "D", "F", "J", "K", "L"];
const hex = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
function check(valid: unknown, message: string): asserts valid {
  if (!valid) throw Error(message);
}
function num(v: unknown, lo: number, hi: number): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
}
function int(v: unknown, lo: number, hi: number): v is number {
  return num(v, lo, hi) && Number.isInteger(v);
}
function record(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function note(v: unknown, i: number, end: number): Note {
  const err = "ノーツ " + (i + 1) + " の";
  check(record(v) && int(v.time, 0, end), err + "時刻が範囲外です。");
  check(int(v.lane, 0, 6), err + "レーンが範囲外です。");
  const width = v.width ?? 1;
  check(
    int(width, 1, v.lane === 0 ? 4 : 7 - v.lane),
    err + "幅がレーンを超えています。",
  );
  check(
    v.type === "Tap" || v.type === "Long" || v.type === "Slide",
    err + "種類は Tap・Long・Slide を指定してください。",
  );
  const duration = v.duration ?? 0;
  check(
    int(
      duration,
      v.type === "Tap" ? 0 : 201,
      v.type === "Tap" ? 0 : end - v.time,
    ),
    err +
      "長さが不正です。長押しとスライドは201 ms以上で曲内に収めてください。",
  );
  if (v.type === "Slide") {
    check(
      v.lane > 0 &&
        width === 1 &&
        int(v.endLane, 1, 6) &&
        v.endLane !== v.lane &&
        !v.requireRelease,
      err + "スライドは中央の異なる2鍵を指定してください。",
    );
    check(
      duration >= 100 * Math.abs(v.endLane - v.lane),
      err + "スライドは1鍵ごとに100 ms以上必要です。",
    );
  }
  const color =
    v.color !== null && v.color !== undefined && v.color !== ""
      ? v.color
      : v.type === "Long"
        ? "#ffcf81"
        : "#8af7f3";
  check(typeof color === "string" && hex.test(color), err + "色が不正です。");
  check(
    v.nextBgColor == null ||
      v.nextBgColor === "" ||
      (typeof v.nextBgColor === "string" && hex.test(v.nextBgColor)),
    err + "背景色が不正です。",
  );
  check(
    v.requireRelease === undefined || typeof v.requireRelease === "boolean",
    err + "離鍵指定が不正です。",
  );
  return {
    ...v,
    time: v.time,
    lane: v.lane,
    type: v.type,
    duration,
    width,
    color,
  };
}
const byTime = (a: { time: number }, b: { time: number }) => a.time - b.time;
export function alignCues(notes: Note[], existing: Cue[]): Cue[] {
  const map = new Map(existing.map((c) => [c.time, c]));
  return notes
    .filter((n) => !n.lane)
    .map(
      (n) =>
        map.get(n.time) ?? {
          time: n.time,
          color: (n.nextBgColor || n.color || first).slice(0, 7),
          shape: "arch",
          strength: 72,
        },
    );
}
export function occupies(n: Note, lane: number) {
  return n.type === "Slide"
    ? lane >= Math.min(n.lane, n.endLane!) &&
        lane <= Math.max(n.lane, n.endLane!)
    : covers(n, lane);
}
export function freeAt(n: Note) {
  return n.time + Math.max(1, n.duration) + (n.type === "Slide" ? 1 : 0);
}
export function validateNotes(notes: Note[], end: number) {
  check(notes.length <= maxNotes, "ノーツ数が上限を超えています。");
  const until = new Array<number>(7).fill(-1);
  let aurora = 0;
  let left = 0;
  for (const [i, n] of notes.entries()) {
    note(n, i, end);
    if (!n.lane) aurora++;

    for (let lane = 0; lane < 7; lane++) {
      if (!occupies(n, lane)) continue;
      check(
        n.time >= until[lane],
        n.time + " ms で " + lanes[lane] + " のノーツが重なっています。",
      );
      until[lane] = freeAt(n);
    }
  }
  const playable = expandSlides(notes);
  check(
    playable.length <= maxNotes,
    "スライド展開後のノーツ数が上限を超えています。",
  );
  for (const [i, n] of playable.entries()) {
    while (playable[left].time < n.time - 1000) left++;
    check(i - left < 64, "1秒間のノーツ数が64個を超えています。");
  }
  check(aurora <= 512, "Aurora は512個まで配置できます。");
}
export function backgroundPoints(raw: unknown, end: number): BackgroundPoint[] {
  check(
    Array.isArray(raw) && raw.length <= 512,
    "背景の変化は512個まで設定できます。",
  );
  const points = raw
    .map((v: unknown) => {
      check(
        record(v) &&
          int(v.time, 0, end) &&
          int(v.fade, 0, maxDuration) &&
          typeof v.color === "string" &&
          v.color.length === 7 &&
          hex.test(v.color),
        "背景の時刻・色・フェード時間を確認してください。",
      );
      const shape = v.shape;
      check(
        shape === undefined ||
          (typeof shape === "string" && Object.hasOwn(forms, shape)),
        "背景の光の種類が不正です。",
      );
      const strength = v.strength ?? 72;
      check(int(strength, 0, 100), "背景の光の強さが不正です。");
      return {
        time: v.time,
        color: v.color,
        fade: v.fade,
        ...(shape ? { shape: shape as Cue["shape"], strength } : {}),
      };
    })
    .sort(byTime);
  check(
    points.every((p, i) => !i || p.time !== points[i - 1].time),
    "同じ時刻に背景の変化が重複しています。",
  );
  return points;
}
function normalizeLayout(data: Record<string, unknown>, chartEndTime: number) {
  check(
    Array.isArray(data.notes) && data.notes.length <= maxNotes,
    "notes 配列は12,000件以内で指定してください。",
  );
  const notes = data.notes.map((v, i) => note(v, i, chartEndTime)).sort(byTime);
  validateNotes(notes, chartEndTime);
  const raw = data.auroraCues ?? [];
  check(Array.isArray(raw) && raw.length <= 512, "演出データが不正です。");
  const cues: Cue[] = raw
    .map((c: unknown) => {
      check(
        record(c) &&
          int(c.time, 0, chartEndTime) &&
          typeof c.color === "string" &&
          hex.test(c.color) &&
          c.color.length === 7 &&
          typeof c.shape === "string" &&
          Object.hasOwn(forms, c.shape) &&
          int(c.strength, 0, 100),
        "演出の時刻・色・形・強さを確認してください。",
      );
      return {
        ...c,
        time: c.time,
        color: c.color,
        strength: c.strength,
        shape: c.shape as Cue["shape"],
      };
    })
    .sort(byTime);
  const auroraCues = alignCues(notes, cues);
  if (data.auroraCues !== undefined)
    check(
      Array.isArray(data.auroraCues) &&
        auroraCues.length === cues.length &&
        cues.every((c, i) => c.time === auroraCues[i].time),
      "Aurora と演出の時刻が一致しません。",
    );
  return { notes, auroraCues };
}
export const infoKeys = [
  "title",
  "artist",
  "author",
  "chartVersion",
  "targetAudio",
] as const;
export type ChartInfo = Pick<Chart["metadata"], (typeof infoKeys)[number]>;
export function normalize(data: unknown, audioMs: number): Chart {
  check(record(data) && record(data.metadata), "譜面の情報がありません。");
  check(
    data.formatVersion === undefined ||
      data.formatVersion === 1 ||
      data.formatVersion === 2,
    "未対応の譜面バージョンです。",
  );
  const { title, baseBpm, audioDurationMs, audioSha256 } = data.metadata;
  check(
    audioDurationMs === undefined || int(audioDurationMs, 1, maxDuration),
    "参照音源の長さが不正です。",
  );
  check(
    audioSha256 === undefined ||
      (typeof audioSha256 === "string" && /^[a-f0-9]{64}$/.test(audioSha256)),
    "音源の SHA-256 が不正です。",
  );
  for (const key of infoKeys) {
    const v = data.metadata[key];
    if (v !== undefined && typeof v !== "string")
      throw Error("曲・譜面情報は文字列で指定してください。");
  }
  check(
    typeof title === "string" && title.trim().length && title.length <= 160,
    "曲名は1～160文字で指定してください。",
  );
  check(num(baseBpm, 20, 600), "BPM は20～600で指定してください。");
  check(int(audioMs, 1, maxDuration), "音源は10分以内にしてください。");
  const chartEndTime =
    data.chartEndTime === 0 ? audioMs : (data.chartEndTime ?? audioMs);
  // A shared chart may target a recording with more leading silence.
  // Keep both the reference length and the playable adjustment bounded.
  const limit =
    audioDurationMs === undefined
      ? audioMs + 100
      : Math.min(audioDurationMs + 100, audioMs + maxSongOffset + 100);
  check(
    num(chartEndTime, 1, Math.min(maxDuration, limit)),
    "譜面の終了時刻が音源と合いません。音源の組み合わせを確認してください。",
  );
  const { notes, auroraCues } = normalizeLayout(data, chartEndTime);
  const other = data.veryHard;
  check(
    other === undefined || record(other),
    "VERY HARD の譜面データが不正です。",
  );
  const veryHard =
    other === undefined
      ? undefined
      : { ...other, ...normalizeLayout(other, chartEndTime) };
  const timing = data.timingPoints ?? [];
  check(
    Array.isArray(timing) && timing.length <= 2048,
    "タイミング情報が不正です。",
  );
  const timingPoints: TimingPoint[] = timing
    .map((v: unknown) => {
      check(
        record(v) && int(v.time, 0, chartEndTime) && num(v.bpm, 20, 600),
        "BPM 変更が不正です。",
      );
      const speedMultiplier = v.speedMultiplier ?? 1;
      check(
        num(speedMultiplier, 0.25, 4),
        "スクロール倍率は0.25～4で指定してください。",
      );
      return { ...v, time: v.time, bpm: v.bpm, speedMultiplier };
    })
    .sort(byTime);
  if (timingPoints[0]?.time !== 0)
    timingPoints.unshift({ time: 0, bpm: baseBpm, speedMultiplier: 1 });
  check(
    timingPoints.length <= 2048 &&
      timingPoints.every((x, i) => !i || x.time > timingPoints[i - 1].time),
    "タイミング指定の個数・重複を確認してください。",
  );
  // A new chart must never claim the Unity serializer's original hash.
  const { hash, ...rest } = data;
  return {
    ...rest,
    ...(veryHard ? { veryHard } : {}),
    ...(data.background === undefined
      ? {}
      : { background: backgroundPoints(data.background, chartEndTime) }),
    formatVersion: 2,
    metadata: { ...data.metadata, title: title.trim(), baseBpm },
    chartEndTime,
    timingPoints,
    notes,
    auroraCues,
  };
}
export function parseChart(text: string, audioMs: number) {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw Error("JSON 形式の .arc を選んでください。");
  }
  const chart = normalize(data, audioMs);
  serializeChart(chart);
  return chart;
}
export function emptyChart(name: string, baseBpm: number, audioMs: number) {
  return normalize(
    {
      metadata: {
        title:
          name
            .replace(/\.[^.]*$/, "")
            .slice(0, 160)
            .trim() || "Untitled",
        targetAudio: name,
        audioDurationMs: audioMs,
        baseBpm,
      },
      notes: [],
    },
    audioMs,
  );
}
export function editNote(
  chart: Chart,
  selected: Note | undefined,
  next?: Note,
): Chart {
  const notes = chart.notes.filter((n) => n !== selected);
  if (next) notes.push(next);
  notes.sort(byTime);
  validateNotes(notes, chart.chartEndTime);
  let cues = chart.auroraCues;
  if (selected?.lane === 0 && next?.lane === 0)
    cues = cues.map((c) =>
      c.time === selected.time ? { ...c, time: next.time } : c,
    );
  return { ...chart, notes, auroraCues: alignCues(notes, cues) };
}

export function serializeChart(c: Chart) {
  const pretty = JSON.stringify(c, null, 2);
  if (new Blob([pretty]).size <= maxBytes) return pretty;
  const compact = JSON.stringify(c);
  check(
    new Blob([compact]).size <= maxBytes,
    "書き出し後の譜面が4 MBを超えます。拡張データを減らしてください。",
  );
  return compact;
}
