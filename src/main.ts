import { assigned, controls, setupControls, keyLabel } from "./controls.ts";
import { setupFullscreen, centerLanes, syncStage } from "./fullscreen.ts";
import { resultPanel, progressPanel } from "./records-ui.ts";
import { setupPractice, segment, type Drill } from "./practice.ts";
import { feedback, timingText, mixSettings } from "./feedback.ts";
import { tutorial } from "./tutorial.ts";
import { outcome, chartLabel, clearScore, timingSide } from "./results.ts";
import { analysis } from "./analysis.ts";
import { backdrop } from "./backdrop.ts";
import { calibrate } from "./calibrate.ts";
import {
  playNotes,
  layoutOf,
  updateLayout,
  levels,
  judgmentTail as tail,
  inputLimit,
  type Take,
  type Difficulty,
} from "./performance.ts";
import { replays } from "./replays.ts";
import { loadSettings, saveSettings } from "./storage.ts";
import { serializeChart } from "./chart.ts";
import { setlist } from "./setlist.ts";
import { $, all, clock, button, field, selected, set } from "./ui.ts";
import { chartEditor } from "./editor.ts";
import { timelineMap } from "./timing.ts";
import {
  Game,
  Action,
  type ActionController,
  type ActionSource,
  defineActions,
  KeyCode,
} from "@simpludify/web";
import {
  label,
  createJudge,
  auto,
  keys,
  excerpt,
  type Chart,
  type Cue,
  type Result,
  type Input,
} from "./rules.ts";
import { colors, forms, skyTrack } from "./light.ts";
import { Sky, scheduled, type Pulse } from "./sky.ts";
import { Transport, waveform, type Track } from "./transport.ts";
import { highway } from "./board.ts";
declare const MUSIC: string, SAMPLE: Chart, PEAKS: number[];
let songKey = "afterglow",
  songName = "Afterglow.mp3";
const options = controls();
const names = () => options.codes.map(keyLabel);
const mode = () => chartLabel(level, options.six);
let drill: Drill | undefined;
let level: Difficulty = "full",
  replay = false,
  tape: Input[] = [];
let tintAt = skyTrack(SAMPLE);

function immersive(on: boolean) {
  document.body.classList.toggle("cinema", on);
  $("cinemaBar").hidden = !on;
}

let base = SAMPLE,
  duration = base.chartEndTime,
  wave = PEAKS;
let map = timelineMap(base.timingPoints),
  audio: Track | undefined,
  fromEditor = false;
let judge = createJudge(base.notes);
let cueByTime = new Map<number, Cue>();
const pad = defineActions({
  Space: Action.button(),
  KeyS: Action.button(),
  KeyD: Action.button(),
  KeyF: Action.button(),
  KeyJ: Action.button(),
  KeyK: Action.button(),
  KeyL: Action.button(),
  Escape: Action.button(),
});
let player: ActionController<typeof pad>;
const fingers = new Map<number, ActionSource<typeof pad>>();
function resetPlayer() {
  for (const source of fingers.values()) source.dispose();
  fingers.clear();
  if (player) player.keyboardEnabled = false;
  game.engine.input.clear();
}
const caps = all("#keycaps button"),
  grades = all("#grades b");
const game = new Game({
  parent: $("board"),
  assets: { cacheEntries: 0 },
  resolution: { width: 640, height: 720 },
  pixelRatio: Math.min(devicePixelRatio, 1.5),
});
game.element.setAttribute(
  "aria-label",
  "演奏面。Space は左右の光を同時に演奏。Esc で中断。",
);
let draw: ReturnType<typeof highway>;
const sky = new Sky($("sky"));
const records = replays({
  play: (take, cinema) => void run(false, undefined, take, cinema),
});
const calm = field("calm"),
  fx = field("effects"),
  gain = field("volume"),
  offsetField = field("offset");
const prefs = loadSettings({
  calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
  effects: true,
  offset: 0,
  volume: +gain.value,
});
const sounds = feedback(game);
mixSettings("strike", prefs.strike, settings);
mixSettings("verdict", prefs.verdict, settings);
tutorial(options, sounds);
calm.checked = prefs.calm;
fx.checked = prefs.effects;
gain.value = String(prefs.volume);
offsetField.value = String(prefs.offset);
function settings() {
  const offset = Math.max(
    -200,
    Math.min(200, Math.round(+offsetField.value || 0)),
  );
  offsetField.value = String(offset);
  const ok = saveSettings({
    volume: +gain.value,
    strike: +field("strike").value,
    verdict: +field("verdict").value,
    offset,
    calm: calm.checked,
    effects: fx.checked,
  });
  set(
    "prefStatus",
    ok
      ? "設定はこのブラウザに保存されます。"
      : "設定はこのタブ内のみ有効です。",
  );
}
offsetField.onchange = settings;
const transport = new Transport(
  game,
  MUSIC,
  Number(field("volume").value) / 100,
);
let cues = structuredClone(base.auroraCues),
  index = 0;
let solo = false,
  edit = false,
  playing = false,
  busy = false,
  demo = false,
  training = false,
  ready = false;
let start = 0,
  end = duration,
  t = 0,
  correction = 0,
  viewTime = 0,
  ends = false;
let history: Cue[][] = [];
calibrate(
  game,
  $<HTMLDialogElement>("dialog"),
  () => +gain.value / 100,
  (v) => {
    offsetField.value = String(v);
    settings();
  },
);
const notice = (v: string) => set("hint", v);
const cue = () => cues[index];
const pressColor = ["#88ffda", "#ffe19d", "#cac0ff", "#ff9bb3"];
const showLevel = analysis((center) => void run(false, center));
const practiceWindow = setupPractice(
  () => ({
    notes: playable,
    duration,
    weak: $("retry").hidden ? undefined : weak,
  }),
  (plan) => void run(false, undefined, undefined, false, plan),
);
const showResults = resultPanel(
  () => practiceWindow($("retry").hidden ? "peak" : "weak"),
  () => void run(false),
);
progressPanel({
  get: () => ({ chart: base, key: songKey, six: options.six, level }),
  summaries: records.summaries,
  select: (next) => {
    difficulty(next);
    idle();
  },
});
function applyControls() {
  const labels = names();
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
  game.element.setAttribute(
    "aria-label",
    "演奏面。" +
      (options.six ? "中央6鍵" : labels[0] + " で両端を演奏") +
      "。Esc で中断。",
  );
}
const bindings = setupControls(options, (changed) => {
  if (!ready) return;
  applyControls();
  if (changed) {
    difficulty(level);
    idle(
      !playable.length && base.notes.length
        ? "中央のノーツがありません。「6鍵のみ」を解除してください。"
        : "",
    );
  } else {
    sync();
    paint(ends ? end : viewTime, !ends);
  }
});
let playable = base.notes,
  notes = base.notes,
  gateTotal = 0,
  rendered = -1;
let renderedLog: Result["hits"] | undefined;
function rebuild() {
  cueByTime = new Map(cues.map((c) => [c.time, c]));
  tintAt = skyTrack(current());
  notes = (
    drill
      ? segment(playable, duration, drill.from, drill.to)!.chosen
      : excerpt(playable, start, end, false)
  ).map((n) => (n.lane ? n : { ...n, color: cueByTime.get(n.time)!.color }));
  gateTotal = notes.filter((n) => n.lane === 0).length;
  resetPlayer();
  judge = createJudge(notes);
  rendered = -1;
}
let markers: HTMLButtonElement[] = [],
  stones: HTMLElement[] = [];
function markersForChart() {
  $("markers").replaceChildren();
  $("stones").replaceChildren();
  markers = cues.map((c, i) => {
    const b = document.createElement("button");
    b.style.left = (c.time / duration) * 100 + "%";
    b.title = clock(c.time) + " の光を編集 (" + (i + 1) + ")";
    b.setAttribute("aria-label", b.title);
    b.append(document.createElement("i"));
    b.onclick = () => choose(i);
    $("markers").append(b);
    return b;
  });
  stones = cues.map(() => {
    const b = document.createElement("i");
    $("stones").append(b);
    return b;
  });
}
const swatches = colors.map((col, i) => {
  const b = document.createElement("button");
  const name = [
    "ミント",
    "氷色",
    "空色",
    "すみれ",
    "藤色",
    "桜色",
    "夕焼け",
    "金色",
  ][i];
  b.title = name;
  b.setAttribute("aria-label", name);
  b.style.setProperty("--c", col);
  b.onclick = () => change({ color: col });
  $("swatches").append(b);
  return b;
});
const shapes = Object.entries(forms).map(([shape, name]) => {
  const b = document.createElement("button");
  b.textContent = name;
  b.onclick = () => change({ shape: shape as Cue["shape"] });
  $("shapes").append(b);
  return b;
});
function timeline() {
  const el = $<HTMLCanvasElement>("wave");
  const w = (el.width = Math.round(el.clientWidth * 2)),
    h = (el.height = Math.round(el.clientHeight * 2)),
    ctx = el.getContext("2d")!;
  const n = Math.min(wave.length, Math.floor(w / 6));
  for (let i = 0; i < n; i++) {
    const y = wave[Math.floor((i * wave.length) / n)] * h * 0.91;
    ctx.fillStyle = tintAt((i / n) * duration) + "99";
    ctx.fillRect(
      (i * w) / n,
      (h - y) / 2,
      Math.max(1, w / n - 2.6),
      Math.max(1, y),
    );
  }
  markers.forEach((b, i) => {
    b.style.setProperty("--c", cues[i].color);
    stones[i].style.setProperty("--c", cues[i].color);
    b.classList.toggle("current", edit && index === i);
  });
}
let previewStart = -1,
  previewShown = false;
function preview() {
  previewStart = performance.now();
  previewShown = fx.checked;
}
function sync() {
  document.body.classList.toggle("editing", edit);
  syncStage();
  selected($("live"), !edit);
  selected($("edit"), edit);
  selected($("solo"), solo);
  selected($("normal"), level === "normal");
  selected($("full"), level === "full");
  selected($("veryHard"), level === "veryHard");
  button("veryHard").title = base.veryHard
    ? ""
    : "「譜面を編集」で HARD を複製して作成できます。";
  records.lock(!ready || playing || busy || edit);
  set("lightLabel", base.background ? "成功時の光の色" : "空と光の色");
  $("title").classList.toggle("longTitle", base.metadata.title.length > 10);
  caps.forEach((b, i) => {
    (b as HTMLButtonElement).disabled = solo
      ? i !== 0 && i !== 7
      : options.six && (i === 0 || i === 7);
  });
  set("title", base.metadata.title);
  $("title").title = base.metadata.title;
  document.title = "Aurora Rhythm — " + base.metadata.title;
  set("tempo", base.metadata.baseBpm + " BPM");
  set("duration", clock(duration));
  set("trackEnd", clock(duration));
  if (cues.length) {
    set("cueTime", clock(cue().time) + " · " + (index + 1) + "/" + cues.length);
    set("amount", cue().strength + "%");
    field("strength").value = String(cue().strength);
  }
  set("length", playable.length + " NOTES");
  const [aurora, ...central] = names();
  const layout =
    central.slice(0, 3).join(" ") + " / " + central.slice(3).join(" ");
  set(
    "guide",
    solo
      ? "両端が白い線に重なる瞬間に " +
          aurora +
          " を1回。" +
          (assigned(options, 0).length === 3 ? "左右の Shift も使えます。" : "")
      : options.six
        ? layout + " の6鍵で演奏。両端の光は自動で流れます。"
        : layout +
          " と両端の " +
          aurora +
          "。" +
          (level === "veryHard"
            ? "長押し中も別の鍵のリズムに注目。"
            : "金色は長押し、幅広はどちらか1鍵。"),
  );
  $("showResults").hidden = !ends || edit || demo;
  $("record").hidden = $("stones").hidden = options.six;
  set("fxLabel", options.six ? "両端の光を自動で流す" : "成功の光を重ねる");
  swatches.forEach((b, i) => selected(b, colors[i] === cue()?.color));
  shapes.forEach((b, i) => selected(b, Object.keys(forms)[i] === cue()?.shape));
  for (const id of [
    "openTrack",
    "normal",
    "skyEdit",
    "chartEdit",
    "edit",
    "live",
    "solo",
    "full",
    "veryHard",
    "openRating",
    "six",
    "learn",
    "practice",
    "progressOpen",
    "prev",
    "next",
    "save",
    "load",
    "settings",
    "strength",
    "undo",
  ]) {
    button(id).disabled =
      !ready ||
      busy ||
      playing ||
      (id === "veryHard" && !base.veryHard) ||
      (id === "solo" && options.six) ||
      (id === "practice" && !playable.length) ||
      (id === "undo" && !history.length) ||
      (!cues.length && ["edit", "solo", "prev", "next"].includes(id));
  }
  for (const b of [...markers, ...swatches, ...shapes])
    b.disabled = !ready || busy || playing;
  button("go").disabled = !ready || busy || !playable.length;
  button("demo").disabled = !ready || busy || playing || !playable.length;
  set(
    "go",
    !ready || busy
      ? "準備中…"
      : playing
        ? "中断する"
        : edit
          ? "区間を試す"
          : ends
            ? "もう一度"
            : "演奏する",
  );
  set(
    "demo",
    playing
      ? replay
        ? "再生中"
        : demo
          ? "お手本"
          : "演奏中"
      : edit
        ? "試聴"
        : "お手本",
  );
  set(
    "modeText",
    edit
      ? "LIGHT EDITOR"
      : playing || ends
        ? replay
          ? "REPLAY"
          : training
            ? drill
              ? "PRACTICE　" +
                drill.rate.toFixed(2) +
                "×" +
                (drill.loop ? "　↻ " + drill.pass : "")
              : "PRACTICE"
            : demo
              ? "AUTOPLAY"
              : solo
                ? "AURORA ONLY"
                : mode() + " PLAY"
        : songKey === "night"
          ? "ORIGINAL TRACK  /  02"
          : audio
            ? "LOCAL TRACK"
            : "ORIGINAL TRACK  /  01",
  );
  set(
    "trackText",
    edit
      ? "波形の印で場面を切り替え"
      : playing
        ? "曲に合わせて空の色が変化"
        : cues.length
          ? "光の印を選んで演出を編集"
          : "Space を置くと光を編集できます",
  );
  timeline();
}
function choose(i: number) {
  if (playing || busy || !ready) return;
  if (!cues.length) return;
  edit = true;
  index = (i + cues.length) % cues.length;
  idle();
}
function changeCues(next: Cue[]) {
  cues = next;
  base = updateLayout(base, level, {
    notes: layoutOf(base, level).notes,
    auroraCues: cues,
  });
}
function change(patch: Partial<Cue>, save = true) {
  if (playing || busy) return;
  if (save) {
    history.push(structuredClone(cues));
    if (history.length > 80) history.shift();
  }
  changeCues(cues.map((c, i) => (i === index ? { ...c, ...patch } : c)));
  songs.changed();
  editor.reset();
  rebuild();
  sync();
  preview();
  paint(viewTime, true);
  notice("この場面の光を更新しました。「保存」で譜面を書き出せます。");
}
function idle(message = "") {
  transport.stop();
  drill = undefined;
  immersive(false);
  replay = false;
  playing = false;
  ends = false;
  busy = false;
  training = false;
  if (fromEditor) {
    fromEditor = false;
    editor.open();
  }
  previewStart = -1;
  previewShown = false;
  start = 0;
  end = duration + tail;
  correction = 0;
  t = 0;
  $("retry").hidden = true;
  document.body.classList.remove("playing");
  rebuild();
  sync();
  notice(
    message ||
      (edit
        ? "試聴でお手本を再生。スイッチで成功時の光を比較できます。"
        : matchMedia("(pointer: coarse)").matches
          ? "画面下のキーをタップ。横向きなら判定線もタップできます。"
          : "お手本で確認できます。Esc で中断。"),
  );
  viewTime = edit ? cue().time - 1040 : 660;
  paint(viewTime, true);
}
let previousScore: Result,
  weak = 0;
function renderScore(r: Result) {
  $("meter").hidden = !playing || edit;
  if (playing && !edit) {
    const pct = r.points / 10000;
    $("meterFill").style.width = pct + "%";
    $("meter").classList.toggle("reached", r.points >= clearScore);
    set(
      "meterLabel",
      (r.points >= clearScore ? "CLEAR " : "") +
        (Math.floor(pct * 10) / 10).toFixed(1) +
        "%",
    );
  }
  set("score", String(r.points).padStart(7, "0"));
  set("combo", String(ends ? r.max : r.combo));
  set("comboLabel", ends ? "MAX COMBO" : "COMBO");
  set(
    "scoreHeading",
    ends
      ? replay
        ? "REPLAY RESULT"
        : demo
          ? "DEMO RESULT"
          : training
            ? "PRACTICE RESULT"
            : "RESULT"
      : "SCORE",
  );
  grades.forEach((g, i) => {
    const txt = String(r.counts[i]);
    if (g.textContent !== txt) g.textContent = txt;
  });
  // Replaying a delayed input can replace a miss with a hit without changing
  // the number of judgments. A replay always has a new event array.
  if (renderedLog === r.hits && rendered === r.hits.length) return;
  renderedLog = r.hits;
  rendered = r.hits.length;
  let got = 0;
  const gates = new Map(
    r.hits
      .filter((h) => notes[h.id].lane === 0 && h.part === "head")
      .map((h) => [notes[h.id].time, h]),
  );
  stones.forEach((b, i) => {
    const h = gates.get(cues[i].time);
    const status = h ? (h.g < 3 ? "hit" : "miss") : "";
    if (b.className !== status) b.className = status;
    if (status === "hit") got++;
  });
  set("got", got + " / " + gateTotal);
}
function paint(time: number, still = false) {
  const chartMs = still ? viewTime : time;
  const r = judge.at(still ? -2000 : time - correction);
  previousScore = r;
  if (playing && !demo && !replay && !still)
    sounds.judgments(r.hits, time - correction);
  const tint = tintAt(still && edit ? cue().time + 800 : chartMs);
  document.documentElement.style.setProperty("--hot", tint);
  const pulses: Pulse[] = still ? [] : scheduled(base.background, chartMs);
  if (!still && options.six && fx.checked) {
    for (const c of cues) {
      const age = chartMs - c.time;
      if (age < 0) break;
      if (age <= 1600) pulses.push({ cue: c, age, grade: 0 });
    }
  }
  if (!still && fx.checked)
    for (let i = r.hits.length - 1; i >= 0; i--) {
      const hit = r.hits[i];
      const age = time - correction - hit.at;
      if (age > 1600) break;
      if (
        age < 0 ||
        hit.g === 3 ||
        hit.part !== "head" ||
        notes[hit.id].lane !== 0
      )
        continue;
      const c = cueByTime.get(notes[hit.id].time);
      if (c) pulses.push({ cue: c, age, grade: hit.g });
    }
  if (still && previewShown && fx.checked && edit) {
    const age = performance.now() - previewStart;
    if (age <= 1600) pulses.push({ cue: cue(), age, grade: 0 });
    else previewShown = false;
  }
  sky.paint(
    still ? performance.now() * 0.55 : chartMs,
    tint,
    pulses,
    calm.checked,
    still || ends,
  );
  draw(r, chartMs, tint, solo, calm.checked, map, options);
  renderScore(r);
  const at = still
    ? edit
      ? cue().time
      : 0
    : Math.min(duration, Math.max(start, time));
  $("needle").style.left = (at / duration) * 100 + "%";
  set("position", clock(at));
  if (replay) set("cinemaTime", clock(at) + " / " + clock(duration));
  const last = r.hits.at(-1);
  let side = "";
  let msg = "",
    sub = "";
  if (ends) {
    const summary = outcome(r);
    msg = replay
      ? "REPLAY"
      : demo
        ? "AUTOPLAY"
        : training
          ? "PRACTICE"
          : summary.perfect
            ? "ALL AURORA"
            : summary.fc
              ? "FULL COMBO"
              : summary.clear
                ? "CLEAR"
                : "NOT CLEARED";
    sub =
      (replay || demo || training ? "" : summary.rank + "　·　") +
      r.points.toLocaleString("en-US") +
      " PTS";
  } else if (!still && time < start) {
    msg = String(Math.ceil((start - time) / (1000 * (drill?.rate ?? 1))));
    sub = training || edit ? "PREVIEW" : "READY";
  } else if (
    !still &&
    r.excess &&
    time - correction - r.lastStray < 260 &&
    r.lastStray >= (last?.at ?? -Infinity)
  ) {
    msg = "EXTRA";
    sub = "過剰入力 × " + r.excess;
  } else if (!still && last && time - correction - last.at < 340) {
    msg = label[last.g];
    sub =
      last.dt == null
        ? last.part === "hold"
          ? "HOLD"
          : ""
        : last.g === 3
          ? ""
          : timingText(last.dt / (drill?.rate ?? 1));
    if (last.dt !== undefined && last.g < 3)
      side = timingSide(last.dt / (drill?.rate ?? 1));
  }
  set("judge", msg);
  set("dt", sub);
  $("dt").className = side;
  $("judge").style.color =
    msg === "EXTRA"
      ? pressColor[3]
      : last && !ends
        ? pressColor[last.g]
        : "#a2ffe4";
}
function finish() {
  immersive(false);
  playing = false;
  resetPlayer();
  ends = true;
  transport.stop();
  document.body.classList.remove("playing");
  sync();
  paint(end);
  if (fromEditor) {
    idle("試奏が終了しました。");
    return;
  }
  if (edit) {
    idle("区間が終了しました。色や強さを変えてすぐに試せます。");
    return;
  }
  const r = previousScore;
  if (drill?.loop) {
    void run(false, undefined, undefined, false, {
      ...drill,
      pass: drill.pass + 1,
      previous: r.points,
    });
    return;
  }
  if (!demo)
    showResults(
      r,
      base.metadata.title + "　·　" + mode(),
      replay
        ? "REPLAY"
        : training
          ? "PRACTICE　" + (drill?.rate ?? 1).toFixed(2) + "×"
          : "RESULT",
      names(),
      drill?.rate ?? 1,
    );
  if (replay) {
    notice("リプレイが終了しました。");
    return;
  }
  if (!demo && !training) void records.save(tape, r);
  if (demo) {
    notice("お手本が終了しました。「もう一度」で手動演奏できます。");
    return;
  }
  const bad = r.hits
    .filter((h) => h.g > 0)
    .sort((a, b) => b.g - a.g || Math.abs(b.dt ?? 0) - Math.abs(a.dt ?? 0))[0];
  if (bad) {
    weak = notes[bad.id].time;
    set("retry", clock(weak) + " 付近を練習する →");
    $("retry").hidden = false;
  }
  const timed = r.hits.filter((e) => e.dt != null && e.g < 3);
  const mean =
    timed.reduce((v, h) => v + h.dt!, 0) /
    Math.max(1, timed.length) /
    (drill?.rate ?? 1);
  notice(
    timed.length
      ? "打鍵の平均は " +
          (Math.abs(mean) < 0.5
            ? "±0 ms"
            : Math.abs(Math.round(mean)) +
              " ms " +
              (mean > 0 ? "遅め" : "早め")) +
          "。" +
          (training ? "区間練習の結果です。" : "")
      : training
        ? "区間練習が終了しました。記録には残りません。"
        : "「お手本」でキーを押す位置を確認できます。",
  );
}
async function run(
  automatic: boolean,
  practice?: number,
  take?: Take,
  cinema = false,
  plan?: Drill,
) {
  if (busy || !ready) return;
  if (playing) {
    idle("中断しました。");
    return;
  }
  ends = false;
  replay = !!take;
  tape = [];
  records.clearBadge();
  demo = automatic;
  busy = true;
  drill = plan;
  training = !!plan || practice !== undefined || edit;
  const center = practice ?? cue()?.time ?? 0;
  start = fromEditor ? center : training ? Math.max(0, center - 1800) : 0;
  // Keep the head of any hold that contributes to the practice window.
  if (training && !fromEditor) {
    for (const n of playable)
      if (n.time < start && n.time + n.duration >= center - 1000)
        start = n.time;
  }
  end =
    (fromEditor
      ? Math.min(duration, start + 4000)
      : training
        ? Math.min(duration, center + 1800)
        : duration) + tail;
  // Extend the cut for holds that start inside the selected interval.
  const cut = end - tail;
  for (const n of playable)
    if (n.time >= start && n.time <= cut && n.type === "Long")
      end = Math.max(end, n.time + n.duration + tail);
  if (plan) {
    const section = segment(playable, duration, plan.from, plan.to);
    if (!section) {
      idle("この区間にノーツがありません。");
      return;
    }
    start = section.start;
    end = section.stop + tail;
  }
  const offset = Math.max(
    -200,
    Math.min(200, Math.round(+field("offset").value || 0)),
  );
  correction = demo || replay ? 0 : offset * (plan?.rate ?? 1);
  field("offset").value = String(offset);
  rebuild();
  if (take) judge = createJudge(notes, take.events);
  else if (demo) judge = createJudge(notes, auto(notes));
  previewShown = false;
  $("retry").hidden = true;
  sync();
  notice("音源を準備中…");
  try {
    const lead = plan && plan.pass > 1 ? 800 : training ? 1250 : 1650;
    if (
      !(await transport.play(
        start,
        Math.min(duration, plan ? end - tail : end),
        lead,
        plan?.rate,
      ))
    )
      return;
    if (document.hidden) {
      idle("タブが非表示になったため中断しました。");
      return;
    }
    t = start - lead * (plan?.rate ?? 1);
    if (!demo && !replay) sounds.prepare();
    playing = true;
    player.keyboardEnabled = true;
    busy = false;
    document.body.classList.add("playing");
    immersive(replay && cinema);
    sync();
    notice(
      plan
        ? plan.rate.toFixed(2) +
            "×　" +
            (plan.loop ? "↻ " + plan.pass + " 周目　" : "") +
            (plan.previous !== undefined
              ? "前回 " + plan.previous.toLocaleString("ja-JP") + " 点。"
              : "") +
            "Esc で中断。"
        : (training ? "区間練習。" : "") +
            (replay
              ? "リプレイ再生中。"
              : demo
                ? "自動演奏中。"
                : "白い線でキーを押します。") +
            "Esc で中断。",
    );
    game.element.focus({ preventScroll: true });
    centerLanes();
  } catch {
    idle(
      "音声を開始できませんでした。ブラウザで音声を許可して再試行してください。",
    );
  }
}
function interrupt() {
  if (playing || busy) idle("画面が非アクティブになったので中断しました。");
}
function readControls() {
  let tapped = false;
  for (const edge of player.events) {
    const key = edge.action.name;
    if (key === "Escape") {
      if (edge.down) {
        idle("中断しました。");
        return;
      }
      continue;
    }
    if (
      demo ||
      replay ||
      (solo && keys[key] !== 0) ||
      (options.six && keys[key] === 0)
    )
      continue;
    const at = transport.time(edge.time) - correction;
    if (at >= start - 200 && at < end) {
      const input = { key, at, down: edge.down };
      if (!training && tape.length <= inputLimit) tape.push(input);
      if (edge.down) tapped = true;
      judge.add(input);
    }
  }
  // A chord delivered in one update has a single attack.
  if (tapped) sounds.tap();
}
$("exitCinema").onclick = () => idle("鑑賞を終了しました。");
const dialog = $<HTMLDialogElement>("dialog");
dialog.addEventListener("close", settings);
$("settings").onclick = () => {
  settings();
  dialog.showModal();
};
$("close").onclick = () => dialog.close();
$("go").onclick = () => void run(false);
$("demo").onclick = () => void run(true);
$("retry").onclick = () => void run(false, weak);
$("live").onclick = () => {
  edit = false;
  idle();
};
$("edit").onclick = () => choose(index);
function difficulty(next: Difficulty, fresh = false, keepMode = false) {
  const previous = level;
  if (options.six && next === "solo") next = "normal";
  level =
    (next === "solo" && !base.auroraCues.length) ||
    (next === "veryHard" && !base.veryHard)
      ? "full"
      : next;
  if (fresh || (level === "veryHard") !== (previous === "veryHard")) {
    const lastTime = keepMode ? cue()?.time : undefined;
    cues = layoutOf(base, level).auroraCues;
    index = Math.max(
      0,
      cues.findIndex((c) => c.time === lastTime),
    );
    history = [];
    if (!cues.length) edit = false;
    editor.reset();
    skyEditor.reset();
    markersForChart();
  }
  solo = level === "solo";
  playable = playNotes(base, level, options.six);
  const rating = showLevel(
    playable,
    base.metadata.title + "　·　" + mode(),
    duration,
  );
  records.select(songKey, base, level, options.six, rating ?? 0);
}
for (const l of Object.keys(levels) as Difficulty[])
  $(l).onclick = () => {
    difficulty(l);
    idle();
  };
$("prev").onclick = () => choose(index - 1);
$("next").onclick = () => choose(index + 1);
$("undo").onclick = () => {
  const prev = history.pop();
  if (prev) {
    const i = cues.findIndex(
      (e, i) => JSON.stringify(e) !== JSON.stringify(prev[i]),
    );
    if (i >= 0) index = i;
    changeCues(prev);
    songs.changed();
    editor.reset();
    idle("直前の変更を戻しました。");
  }
};
let sliding = false;
field("strength").oninput = () => {
  change({ strength: +field("strength").value }, !sliding);
  sliding = true;
};
field("strength").onchange = () => {
  sliding = false;
};
// Editors see the selected layout. Exports, drafts and replays always use
// the complete document so editing one chart cannot overwrite the other.
const current = () => ({ ...base, ...layoutOf(base, level), auroraCues: cues });
function saveChart() {
  let text: string;
  try {
    text = serializeChart(base);
  } catch (e) {
    return (e as Error).message;
  }
  const file = new Blob([text], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download =
    (base.metadata.title.replace(/[^\p{L}\p{N}_. -]/gu, "_").slice(0, 100) ||
      "Untitled") + ".arc";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 15000);
  songs.exported();
  return a.download + " を書き出しました。音源は含みません。";
}
const editor = chartEditor({
  get: current,
  advanced: () => level === "veryHard",
  six: () => options.six,
  names,
  duplicate() {
    if (base.veryHard || !base.notes.length) return;
    const next = { ...base, veryHard: structuredClone(layoutOf(base, "full")) };
    serializeChart(next);
    base = next;
    difficulty("veryHard");
    songs.changed();
    idle();
  },
  wave: () => wave,
  transport,
  export: saveChart,
  apply(c) {
    base = updateLayout(base, level, c);
    cues = c.auroraCues;
    songs.changed();
    skyEditor.reset();
    history = [];
    index = Math.min(index, Math.max(0, cues.length - 1));
    if (!cues.length) edit = false;
    difficulty(level);
    markersForChart();
    idle(
      c.notes.length
        ? "配置を更新しました。「選曲」から自動保存を開けます。"
        : "「譜面を編集」で最初のノーツを配置してください。",
    );
  },
  play(ms) {
    fromEditor = true;
    edit = false;
    difficulty(level === "veryHard" ? "veryHard" : "full");
    void run(false, ms);
  },
});
$("save").onclick = () => notice(saveChart());
$("chartEdit").onclick = () => {
  edit = false;
  difficulty(level === "veryHard" ? "veryHard" : "full");
  idle();
  editor.open();
};
const skyEditor = backdrop({
  get: current,
  calm: () => calm.checked,
  transport,
  save: saveChart,
  apply(points) {
    const c = { ...base };
    if (points === undefined) delete c.background;
    else c.background = points;
    base = c;
    editor.reset();
    songs.changed();
    idle();
  },
});
$("skyEdit").onclick = () => {
  edit = false;
  idle();
  skyEditor.open();
};

const songs = setlist({
  get: () => ({ chart: base, audio, key: songKey, name: songName, level }),
  transport,
  notice,
  edit: () => editor.open(),
  canImport: () => !playing && !busy && edit,
  six: () => options.six,
  toggleSix: bindings.toggle,
  auroraKey: () => names()[0],
  apply({ chart: c, audio: buffer, key, name, level: next }, keepMode) {
    const nextWave = buffer
      ? waveform(buffer.value!, c.chartEndTime)
      : PEAKS.slice(
          0,
          Math.ceil((PEAKS.length * c.chartEndTime) / SAMPLE.chartEndTime),
        );
    const nextMap = timelineMap(c.timingPoints);
    transport.select(buffer);
    audio = buffer;
    base = c;
    duration = c.chartEndTime;
    wave = nextWave;
    map = nextMap;
    edit = keepMode && edit;
    songKey = key;
    songName = name;
    difficulty(next, true, keepMode);
    idle(
      playable.length
        ? "譜面を読み込みました。"
        : "新規譜面です。「譜面を編集」でノーツを配置できます。",
    );
  },
});
gain.oninput = () => {
  transport.levelTo(+gain.value / 100);
  settings();
};
fx.onchange = () => {
  settings();
  if (!playing && edit && fx.checked) preview();
  if (playing) game.element.focus({ preventScroll: true });
};
calm.onchange = () => {
  settings();
  if (!playing) paint(ends ? end : viewTime, !ends);
};
let previousTick = 0;
game.scene("play", ({ scene, actions, onUpdate, onDispose, signal }) => {
  player = actions(pad, {
    Space: { keys: [KeyCode.Space, KeyCode.ShiftLeft, KeyCode.ShiftRight] },
    KeyS: { keys: [KeyCode.S] },
    KeyD: { keys: [KeyCode.D] },
    KeyF: { keys: [KeyCode.F] },
    KeyJ: { keys: [KeyCode.J] },
    KeyK: { keys: [KeyCode.K] },
    KeyL: { keys: [KeyCode.L] },
    Escape: { keys: [KeyCode.Escape] },
  });
  player.keyboardEnabled = false;
  applyControls();
  for (const b of caps) {
    const key = pad[b.dataset.key as keyof typeof pad];
    b.addEventListener(
      "pointerdown",
      (e) => {
        if (!playing || demo || replay || fingers.has(e.pointerId)) return;
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        const source = player.createSource(scene);
        fingers.set(e.pointerId, source);
        source.set(key, true, e.timeStamp / 1000);
      },
      { signal },
    );
    function release(e: PointerEvent) {
      const source = fingers.get(e.pointerId);
      if (!source) return;
      source.set(key, false, e.timeStamp / 1000);
      source.dispose();
      fingers.delete(e.pointerId);
    }
    b.addEventListener("pointerup", release, { signal });
    b.addEventListener("pointercancel", release, { signal });
    b.addEventListener("lostpointercapture", release, { signal });
  }
  draw = highway(scene, caps);
  setupFullscreen(game.element, signal, timeline);
  window.addEventListener("blur", interrupt, { signal });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "Escape" && drill && busy) {
        idle("区間練習を中断しました。");
        return;
      }
      if (e.code === "Escape" && playing && replay && !$("cinemaBar").hidden)
        idle("鑑賞を終了しました。");
    },
    { signal },
  );
  document.addEventListener(
    "visibilitychange",
    () => {
      if (document.hidden) interrupt();
    },
    { signal },
  );
  game.element.addEventListener(
    "keydown",
    (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey)
        event.stopImmediatePropagation();
    },
    { capture: true, signal },
  );
  window.addEventListener(
    "resize",
    () => {
      sky.resize();
      timeline();
      if (ready && !playing) paint(ends ? end : viewTime, !ends);
    },
    { signal },
  );
  onDispose(() => sounds.dispose());
  onDispose(() => transport.dispose());
  onUpdate(() => {
    if (!ready) return;
    if (!playing) {
      if (document.querySelector("dialog[open]")) return;
      const now = performance.now();
      if (!calm.checked && now - previousTick > (previewShown ? 35 : 86)) {
        previousTick = now;
        const pulses: Pulse[] = [];
        if (edit && previewShown && fx.checked) {
          if (now - previewStart > 1600) previewShown = false;
          else pulses.push({ cue: cue(), age: now - previewStart, grade: 0 });
        }
        const tint = tintAt(edit ? cue().time + 800 : ends ? end : viewTime);
        sky.paint(now * 0.55, tint, pulses, false);
      }
      return;
    }
    readControls();
    if (!playing) return;
    if (!transport.active) {
      interrupt();
      return;
    }
    t = Math.max(t, transport.time());
    if (t >= end) {
      finish();
      return;
    }
    paint(t);
  });
});
window.addEventListener("pagehide", () => game.dispose(), { once: true });
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
game
  .run("play")
  .then(() => {
    ready = true;
    difficulty(level);
    markersForChart();
    idle();
  })
  .catch((e) => {
    notice("起動できません。PC 版 Chrome で開き直してください。");
    console.error(e);
    game.dispose();
  });
