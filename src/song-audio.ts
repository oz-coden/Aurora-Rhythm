import { maxSongOffset, serializeChart } from "./chart.ts";
import { compareAudio, sharedChart, type Recording } from "./sharing.ts";
import type { Chart } from "./rules.ts";
import type { Track } from "./transport.ts";
import { $, field, set } from "./ui.ts";

declare const BUNDLED_HASHES: Record<string, string>, SAMPLE: Chart;
type Selected = { key: string; audio?: Track; chart: Chart; name: string };

function recording({ key, audio }: Selected): Recording {
  return {
    durationMs: audio
      ? Math.round(audio.value!.duration * 1000)
      : SAMPLE.chartEndTime,
    sha256: BUNDLED_HASHES[key] ?? key,
  };
}

export function acceptAudio(selection: Selected) {
  const result = compareAudio(selection.chart, recording(selection));
  return (
    !result.warning ||
    confirm(
      "「" +
        selection.chart.metadata.title +
        "」と選択した音源を確認してください。\n" +
        result.message +
        "\n別の形式や冒頭の無音の違いでも一致しない場合があります。設定で音源別の補正ができます。\nこの音源で開きますか？",
    )
  );
}

function download(title: string, text: string, suffix = "") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download =
    (title.replace(/[^\p{L}\p{N}_. -]/gu, "_").slice(0, 100) || "Untitled") +
    suffix +
    ".arc";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 15000);
  return a.download;
}

export function songAudio(get: () => Selected, apply: (ms: number) => void) {
  const input = field("songOffset");
  const memory = new Map<string, number>();
  const storageKey = () => "aurora.sync." + recording(get()).sha256;
  function select() {
    const key = storageKey();
    let ms = memory.get(key);
    if (ms === undefined) {
      try {
        ms = Number(localStorage.getItem(key));
      } catch {}
    }
    if (
      ms === undefined ||
      !Number.isInteger(ms) ||
      Math.abs(ms) > maxSongOffset
    )
      ms = 0;
    input.value = String(ms);
    apply(ms);
    set("songStatus", "同じ音源の譜面で共有し、このブラウザに保存します。");
  }
  function change(value: number) {
    const ms = Math.max(
      -maxSongOffset,
      Math.min(maxSongOffset, Math.round(value || 0)),
    );
    input.value = String(ms);
    const key = storageKey();
    apply(ms);
    memory.set(key, ms);
    let status = "このブラウザに保存しました。";
    try {
      if (ms) localStorage.setItem(key, String(ms));
      else localStorage.removeItem(key);
    } catch {
      status = "保存できないため、このタブでのみ有効です。";
    }
    set("songStatus", (ms > 0 ? "+" : "") + ms + " ms　" + status);
  }
  input.onchange = () => change(+input.value);
  $("earlier").onclick = () => change(+input.value - 10);
  $("later").onclick = () => change(+input.value + 10);
  $("resetSongOffset").onclick = () => change(0);
  $("settings").addEventListener("click", () => {
    const selection = get(),
      audio = recording(selection);
    set(
      "audioSummary",
      selection.name +
        "　" +
        (audio.durationMs / 1000).toFixed(3) +
        " 秒　" +
        compareAudio(selection.chart, audio).message,
    );
  });

  const dialog = $<HTMLDialogElement>("shareDialog");
  const title = field("shareTitle"),
    hash = field("shareHash");
  function share() {
    const selection = get();
    const audio = recording(selection);
    const m = selection.chart.metadata;
    const stem = selection.name
      .replace(/\.[^.]*$/, "")
      .slice(0, 160)
      .trim();
    const derived =
      !BUNDLED_HASHES[selection.key] &&
      (m.title === stem || m.title === selection.name);
    title.value = derived ? "" : m.title;
    title.placeholder = derived ? "ファイル名に代わる曲名を入力" : "";
    set(
      "shareCredits",
      [
        "アーティスト　" + (m.artist || "未指定"),
        "譜面作者　" + (m.author || "未指定"),
        "版　" + (m.chartVersion || "未指定"),
      ].join("　／　"),
    );
    set(
      "shareDuration",
      "参照音源　" +
        ((m.audioDurationMs ?? audio.durationMs) / 1000).toFixed(3) +
        " 秒" +
        (m.audioSha256 && m.audioSha256 !== audio.sha256
          ? "　元の譜面のハッシュを使います。"
          : ""),
    );
    set("shareStatus", "");
    dialog.showModal();
  }
  $("cancelShare").onclick = () => dialog.close();
  $("shareForm").onsubmit = (e) => {
    e.preventDefault();
    const selection = get();
    try {
      const text = sharedChart(
        selection.chart,
        recording(selection),
        title.value,
        hash.checked,
      );
      download(title.value.trim(), text, ".share");
      dialog.close();
    } catch (e) {
      set("shareStatus", (e as Error).message);
    }
  };
  function save(exported: () => void) {
    const { chart } = get();
    try {
      const name = download(chart.metadata.title, serializeChart(chart));
      exported();
      return name + " を書き出しました。音源は含みません。";
    } catch (e) {
      return (e as Error).message;
    }
  }
  return { select, share, save };
}
