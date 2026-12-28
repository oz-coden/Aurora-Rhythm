import { acceptAudio } from "./song-audio.ts";
import { serializeChart } from "./chart.ts";
import { draftSave } from "./draft-save.ts";
import { prepareTrack, readChart, type BundledTrack } from "./track-files.ts";
import { estimateLevel, levelText } from "./rating.ts";
import { playNotes, digest, type Difficulty } from "./performance.ts";
import type { Chart } from "./rules.ts";
import { Sky } from "./sky.ts";
import {
  drafts,
  storeSong,
  libraryAudio,
  readDraft,
  removeDraft,
  storeDraft,
  type DraftInfo,
} from "./storage.ts";
import type { Transport, Track } from "./transport.ts";
import { $, all, clock, field, selected, set, button } from "./ui.ts";
declare const SAMPLE: Chart, TRACKS: BundledTrack[];
const catalog = TRACKS;
const bundled = (key: string) => catalog.find((t) => t.key === key);
export function originalNumber(key: string) {
  if (key === "afterglow") return "01";
  const i = catalog.findIndex((t) => t.key === key);
  return i < 0 ? undefined : String(i + 2).padStart(2, "0");
}
type Selection = {
  chart: Chart;
  audio?: Track;
  level: Difficulty;
  key: string;
  name: string;
};
export function setlist(host: {
  get: () => Selection;
  apply: (s: Selection, keepMode: boolean) => void;
  transport: Transport;
  notice: (s: string) => void;
  edit: () => void;
  canImport: () => boolean;
  six: () => boolean;
  toggleSix: () => void;
  auroraKey: () => string;
}) {
  const { transport } = host;
  let original: File | undefined;
  const draftStatus = (message: string) => {
    for (const node of all(".draftState")) node.textContent = message;
  };
  const draft = draftSave(storeDraft, draftStatus);
  const files = {
    sample: SAMPLE,
    catalog,
    decode: (file: File) => transport.decode(file),
    lookup: libraryAudio,
  };

  for (const { key, chart } of catalog) {
    const card = document.createElement("button");
    card.id = key;
    card.className = "song";
    const tempo = document.createElement("span");
    const changes = chart.timingPoints
      .map((p) => p.bpm)
      .filter((b, i, a) => b !== a[i - 1]);
    tempo.textContent =
      originalNumber(key) + "　/　" + changes.join("→") + " BPM";
    const title = document.createElement("strong");
    title.textContent = chart.metadata.title;
    const details = document.createElement("small"),
      rating = document.createElement("b");
    details.id = key + "Info";
    rating.id = key + "Level";
    rating.className = "cardLevel";
    card.append(
      document.createElement("canvas"),
      tempo,
      title,
      details,
      rating,
    );
    card.onclick = () => void openFiles(key);
    $("setlist").append(card);
  }
  let desired: Difficulty = "full",
    artReady = false,
    listing = 0;
  function refreshSetlist() {
    const six = host.six();
    if (six && desired === "solo") desired = "normal";
    const style = six ? "中央6鍵" : "6鍵 ＋ " + host.auroraKey();
    $("levelChoices").querySelector<HTMLButtonElement>(
      "[data-level=solo]",
    )!.disabled = six;
    for (const item of all("#levelChoices button"))
      selected(item, item.dataset.level === desired);
    set(
      "levelHint",
      desired === "solo"
        ? host.auroraKey() + " のみ。両端の光を同時に演奏。"
        : desired === "normal"
          ? style + "。音数を減らし、同時押しを省いた譜面。"
          : desired === "veryHard"
            ? style + "。16分の連打・同時押し・長押しを組み合わせた上級譜面。"
            : style + "。基本譜面の全ノーツを演奏。",
    );
    for (const [chart, id, lv] of [
      [SAMPLE, "sampleInfo", "sampleLevel"],
      ...catalog.map(
        ({ chart, key }) => [chart, key + "Info", key + "Level"] as const,
      ),
    ] as const) {
      const notes = playNotes(chart, desired, six);
      set(lv, "推定 " + levelText(estimateLevel(notes)));
      set(id, clock(chart.chartEndTime) + "　·　" + notes.length + " NOTES");
    }
  }
  button("sixTracks").onclick = () => {
    host.toggleSix();
    refreshSetlist();
  };
  for (const b of all("#levelChoices button"))
    b.onclick = () => {
      desired = b.dataset.level as Difficulty;
      refreshSetlist();
    };
  async function keep(file: File, chart: Chart, key: string) {
    const data = serializeChart(chart);
    const id = await digest(new TextEncoder().encode(key + data).buffer);
    await storeSong({
      id,
      chart: data,
      song: key,
      updated: Date.now(),
      title: [
        chart.metadata.title,
        chart.metadata.author,
        chart.metadata.chartVersion,
      ]
        .filter((v) => typeof v === "string" && v.trim())
        .join(" · "),
      filename: file.name,
      file,
    });
  }
  button("keepSong").onclick = async () => {
    if (!original || loading) return;
    button("keepSong").disabled = true;
    const { chart, key } = host.get();
    try {
      await keep(original, chart, key);
      set("libraryStatus", "音源と譜面を保存しました。");
      void listLibrary().then(listDrafts);
    } catch {
      set(
        "libraryStatus",
        "保存できません。端末の空き容量やブラウザ設定を確認してください。",
      );
    } finally {
      button("keepSong").disabled = loading || !original;
    }
  };
  let generation = 0;
  const known = new Set<string>();
  async function listLibrary() {
    const box = $("library"),
      id = ++generation;
    box.textContent = "確認中…";
    button("keepSong").disabled = !original;
    try {
      const items = await drafts(true);
      if (id !== generation) return;
      known.clear();
      const previous = audioChoice.value;
      audioChoice.replaceChildren(
        new Option("ファイルを選択 / 現在の音源", ""),
      );
      const counts = new Map<string, number>();
      for (const d of items) counts.set(d.song, (counts.get(d.song) ?? 0) + 1);
      for (const d of items) {
        if (known.has(d.song)) continue;
        known.add(d.song);
        audioChoice.add(
          new Option(
            d.filename +
              " · " +
              counts.get(d.song) +
              "譜面 · " +
              d.song.slice(0, 8),
            d.song,
          ),
        );
      }
      if (known.has(previous)) audioChoice.value = previous;
      audioChoice.parentElement!.hidden = !items.length;
      box.textContent = items.length ? "" : "保存した曲はここから選べます。";
      for (const d of items) {
        const row = document.createElement("div"),
          open = document.createElement("button"),
          info = document.createElement("small"),
          remove = document.createElement("button");
        open.textContent = d.title;
        info.textContent =
          d.filename + " · " + new Date(d.updated).toLocaleString("ja-JP");
        open.append(info);
        open.onclick = () => void openFiles(d, true);
        remove.textContent = "削除";
        remove.setAttribute("aria-label", d.title + " をライブラリから削除");
        remove.onclick = async () => {
          if (
            loading ||
            !confirm(
              "「" +
                d.title +
                "」の譜面を削除します。この音源を使う最後の譜面の場合は音源も削除します。下書きと演奏記録は残ります。",
            )
          )
            return;
          try {
            await removeDraft(d.id, true);
            set("libraryStatus", "削除しました。");
            await listLibrary();
            void listDrafts();
          } catch {
            set("libraryStatus", "削除できませんでした。");
          }
        };
        row.append(open, remove);
        box.append(row);
      }
    } catch {
      if (id === generation)
        box.textContent = "保存領域を利用できません。ファイルから開けます。";
    }
  }
  async function listDrafts() {
    const list = $("drafts"),
      id = ++listing;
    list.textContent = "確認中…";
    try {
      const items = await drafts();
      if (id !== listing) return;
      list.textContent = items.length
        ? ""
        : "譜面や光、背景を編集すると、ここから復元できます。";
      for (const d of items) {
        const row = document.createElement("div"),
          open = document.createElement("button"),
          remove = document.createElement("button");
        const info = document.createElement("small");
        const local = d.song !== "afterglow" && !bundled(d.song);
        info.textContent =
          new Date(d.updated).toLocaleString("ja-JP") +
          (local
            ? "　·　" +
              d.filename +
              (host.get().key === d.song || known.has(d.song)
                ? ""
                : " を下で選んで復元")
            : "");
        open.textContent = d.title;
        open.append(info);
        open.onclick = () => void openFiles(d);
        remove.textContent = "削除";
        remove.setAttribute("aria-label", d.title + " の自動保存を削除");
        remove.onclick = async () => {
          if (
            loading ||
            !confirm("「" + d.title + "」の自動保存を削除しますか？")
          )
            return;
          try {
            await removeDraft(d.id);
            draft.removed(d.id);
            void listDrafts();
          } catch {
            set("openHint", "自動保存を削除できませんでした。");
          }
        };
        row.append(open, remove);
        list.append(row);
      }
    } catch {
      if (id === listing)
        list.textContent =
          "自動保存を利用できません。.arc で保存してください。";
    }
  }

  const trackDialog = $<HTMLDialogElement>("tracks"),
    form = $<HTMLFormElement>("importForm");
  const audioFile = field("audioFile"),
    chartFile = field("chartFile");
  const audioChoice = $<HTMLSelectElement>("librarySource");
  audioChoice.onchange = () => {
    if (audioChoice.value) audioFile.value = "";
  };
  audioFile.onchange = () => {
    if (audioFile.files?.length) audioChoice.value = "";
  };
  for (const link of all(".trackLinks button")) {
    link.onclick = () => {
      const target = $(link.getAttribute("aria-controls")!);
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: "start" });
    };
  }
  let loading = false;
  $("openTrack").onclick = () => {
    form.reset();
    field("bpm").disabled = false;
    set(
      "openHint",
      "現在の曲　" +
        host.get().chart.metadata.title +
        (draft.unsaved ? "（未保存）" : ""),
    );
    desired = host.get().level;
    refreshSetlist();
    set("libraryStatus", "");
    void listLibrary().then(listDrafts);
    trackDialog.showModal();
    $("trackBody").scrollTop = 0;
    const { key } = host.get();
    for (const card of all("#setlist .song"))
      card.setAttribute(
        "aria-current",
        String(card.id === (key === "afterglow" ? "resetSample" : key)),
      );
    if (!artReady) {
      for (const [i, canvas] of Array.from(
        document.querySelectorAll<HTMLCanvasElement>(".song canvas"),
      ).entries()) {
        new Sky(canvas, true).paint(
          3200 + i * 2600,
          catalog[i - 1]?.color ?? "#54ffcd",
          [],
          false,
          true,
        );
      }
      artReady = true;
    }
  };
  chartFile.onchange = () => {
    field("bpm").disabled = !!chartFile.files?.length;
  };
  $("trackClose").onclick = () => trackDialog.close();
  trackDialog.oncancel = (e) => {
    if (loading) e.preventDefault();
  };
  const discard = () =>
    !draft.unsaved ||
    confirm(
      "未保存の変更を破棄して開きますか？　キャンセルすると今の譜面に戻れます。",
    );
  function install(selection: Selection, keepMode = false) {
    host.apply(selection, keepMode);
    draft.reset();
  }
  async function openFiles(source?: string | DraftInfo, library = false) {
    if (loading) return;
    const current = host.get();
    let song = audioFile.files?.[0];
    const file = chartFile.files?.[0],
      reuse = !source && audioChoice.value;
    if (!source && !song && !file && !reuse) {
      set("openHint", "音源か譜面を選んでください。");
      return;
    }
    loading = true;
    const controls = all(
      "#tracks input, #tracks button, #tracks select",
    ) as HTMLInputElement[];
    for (const item of controls) item.disabled = true;
    set("openHint", "音源と譜面を確認しています…");
    const persist = !source && field("rememberSong").checked;
    let buffer: Track | undefined;
    try {
      if (reuse) {
        song = await libraryAudio(reuse);
        if (!song)
          throw Error("この音源は削除されています。選曲を開き直してください。");
      }
      const stored =
        typeof source === "object"
          ? await readDraft(source, library)
          : undefined;
      const prepared = await prepareTrack(
        stored
          ? { kind: "draft", draft: stored, song: library ? undefined : song }
          : typeof source === "string"
            ? { kind: "catalog", key: source }
            : { kind: "files", song, chart: file, bpm: +field("bpm").value },
        { ...current, original },
        files,
      );
      const { chart, key, name, original: local } = prepared;
      buffer = prepared.audio;
      if ((!source && file && !acceptAudio(prepared)) || !discard()) {
        set("openHint", "今の譜面を保持しました。");
        return;
      }
      if (persist) {
        if (!local) throw Error("保存には持ち込み音源を選んでください。");
        try {
          await keep(local, chart, key);
        } catch {
          throw Error(
            "保存できません。空き容量を確認するか、保存のチェックを外して開いてください。",
          );
        }
      }
      install({ chart, audio: buffer, level: desired, key, name });
      original = local;
      if (persist) host.notice("ライブラリに保存しました。");
      if (stored && !library) {
        draftStatus("復元済み");
        host.notice(
          "自動保存から復元しました。編集すると別の下書きとして残ります。",
        );
      }
      const actual = host.get().level;
      if (desired === "veryHard" && actual === "full")
        host.notice(
          "VERY HARD 未作成のため HARD で開きました。譜面編集で複製できます。",
        );
      if (desired === "solo" && chart.notes.length && actual === "full")
        host.notice("Space がない譜面のため HARD で開きました。");
      trackDialog.close();
      if (!playNotes(chart, actual).length) host.edit();
      else if (host.six() && !playNotes(chart, actual, true).length)
        host.notice(
          "中央のノーツがありません。「6鍵のみ」を解除してください。",
        );
    } catch (e) {
      set("openHint", "読み込めません。" + (e as Error).message);
      $("openHint").scrollIntoView({ block: "nearest" });
    } finally {
      if (buffer && buffer !== host.get().audio) buffer.release();
      for (const item of controls) item.disabled = false;
      button("keepSong").disabled = !original;
      if (trackDialog.open) refreshSetlist();
      field("bpm").disabled = !!chartFile.files?.length;
      loading = false;
    }
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    void openFiles();
  };
  $("resetSample").onclick = () => void openFiles("afterglow");
  $("load").onclick = () => field("file").click();
  field("file").onchange = async () => {
    const file = field("file").files?.[0];
    if (!file || loading) return;
    field("file").value = "";
    loading = true;
    try {
      const prev = draft.revision,
        selection = host.get();
      const next = await readChart(file, selection.audio, SAMPLE);
      if (
        !host.canImport() ||
        prev !== draft.revision ||
        document.querySelector("dialog[open]") ||
        !acceptAudio({ ...selection, chart: next }) ||
        !discard()
      )
        return;
      install({ ...selection, chart: next }, true);
    } catch (e) {
      host.notice("読み込めません。" + (e as Error).message);
    } finally {
      loading = false;
    }
  };
  window.addEventListener("beforeunload", (e) => {
    if (draft.unsaved) {
      e.preventDefault();
      e.returnValue = true;
    }
  });

  return {
    changed: () => void draft.changed(host.get()),
    exported: draft.exported,
  };
}
