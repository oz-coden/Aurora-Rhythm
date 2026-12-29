import { emptyChart, maxBytes, parseChart } from "./chart.ts";
import { digest } from "./performance.ts";
import type { Chart } from "./rules.ts";
import type { Draft } from "./storage.ts";
import type { Track } from "./transport.ts";

type Song = {
  key: string;
  name: string;
  audio?: Track;
  original?: File;
};

export type BundledTrack = {
  series: "origin" | "ignition";
  key: string;
  name: string;
  chart: Chart;
  audio: string;
  color: string;
};

type Source =
  | { kind: "catalog"; key: string }
  | { kind: "files"; song?: File; chart?: File; bpm: number }
  | { kind: "draft"; draft: Draft; song?: File };

function lengthMs(audio: Track | undefined, sample: Chart) {
  return audio ? Math.round(audio.value!.duration * 1000) : sample.chartEndTime;
}

export async function readChart(
  file: File,
  audio: Track | undefined,
  sample: Chart,
) {
  if (!file.size || file.size > maxBytes)
    throw Error("譜面は4 MB以内で選んでください。");
  return parseChart(await file.text(), lengthMs(audio, sample));
}

// Reuse the active handle for chart-only imports. Only a freshly decoded
// handle belongs to this operation until the caller installs the result.
export async function prepareTrack(
  source: Source,
  current: Song,
  {
    sample,
    catalog,
    decode,
    lookup,
  }: {
    sample: Chart;
    catalog: readonly BundledTrack[];
    decode: (file: File) => Promise<Track>;
    lookup: (key: string) => Promise<File | undefined>;
  },
) {
  const key =
    source.kind === "catalog"
      ? source.key
      : source.kind === "draft"
        ? source.draft.song
        : current.key;
  const bundled = catalog.find((t) => t.key === key);
  let acquired: Track | undefined;
  try {
    let song: Song;
    if (source.kind === "files" && source.song) {
      const file = source.song;
      acquired = await decode(file);
      song = {
        key: await digest(await file.arrayBuffer()),
        name: file.name,
        audio: acquired,
        original: file,
      };
    } else if (key === current.key) {
      song = current;
    } else if (bundled) {
      const bytes = Uint8Array.from(atob(bundled.audio), (x) =>
        x.charCodeAt(0),
      );
      acquired = await decode(
        new File([bytes], bundled.name, { type: "audio/mpeg" }),
      );
      song = { key, name: bundled.name, audio: acquired };
    } else if (key === "afterglow") {
      song = { key, name: "Afterglow.mp3" };
    } else {
      if (source.kind !== "draft") throw Error("曲が見つかりません。");
      const file = source.song ?? (await lookup(key));
      if (!file)
        throw Error(
          "下の音源欄で " +
            source.draft.filename +
            " を選び、もう一度この譜面を押してください。",
        );
      if (
        !file.size ||
        file.size > 64 * 1024 * 1024 ||
        (await digest(await file.arrayBuffer())) !== key
      )
        throw Error(
          "音源が異なります。元の " +
            source.draft.filename +
            " を選んでください。",
        );
      acquired = await decode(file);
      song = { key, name: file.name, audio: acquired, original: file };
    }
    const len = lengthMs(song.audio, sample);
    let chart: Chart;
    switch (source.kind) {
      case "catalog":
        chart = bundled?.chart ?? sample;
        break;
      case "draft":
        chart = parseChart(source.draft.chart, len);
        break;
      case "files":
        if (source.chart)
          chart = await readChart(source.chart, song.audio, sample);
        else if (source.song)
          chart = emptyChart(source.song.name, source.bpm, len);
        else throw Error("音源か譜面を選んでください。");
    }
    return { ...song, chart };
  } catch (error) {
    acquired?.release();
    throw error;
  }
}
