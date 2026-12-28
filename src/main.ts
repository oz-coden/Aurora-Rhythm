import { scoreDisplay, judgmentDisplay } from "./hud.ts";
import { ChartDocument } from "./document.ts";
import { PlaybackSession, selection, type Request } from "./session.ts";
import { assigned, controls, setupControls, keyLabel } from "./controls.ts";
import { setupFullscreen, centerLanes, syncStage } from "./fullscreen.ts";
import { resultPanel, progressPanel } from "./records-ui.ts";
import { setupPractice } from "./practice.ts";
import { feedback, mixSettings } from "./feedback.ts";
import { tutorial } from "./tutorial.ts";
import { chartLabel } from "./results.ts";
import { analysis } from "./analysis.ts";
import { backdrop } from "./backdrop.ts";
import { setupBackup } from "./backup.ts";
import { calibrate } from "./calibrate.ts";
import { playNotes, layoutOf, levels, type Difficulty } from "./performance.ts";
import { replays } from "./replays.ts";
import { loadSettings, saveSettings } from "./storage.ts";
import { serializeChart } from "./chart.ts";
import { setlist, originalNumber } from "./setlist.ts";
import { $, all, clock, button, field, selected, set } from "./ui.ts";
import { updateLayout } from "./performance.ts";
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
import { covers, keys, type Chart, type Cue } from "./rules.ts";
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
let level: Difficulty = "full";
let tintAt = skyTrack(SAMPLE);

function immersive(on: boolean) {
  document.body.classList.toggle("cinema", on);
  $("cinemaBar").hidden = !on;
}

let sheet = new ChartDocument(SAMPLE),
  duration = sheet.chart.chartEndTime,
  wave = PEAKS;
let map = timelineMap(sheet.chart.timingPoints),
  audio: Track | undefined;
let session = new PlaybackSession({
  chosen: sheet.chart.notes,
  start: 0,
  stop: duration,
});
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
function holdUntil(lane: number, at: number) {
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
function resetPlayer() {
  for (const { source } of fingers.values()) source.dispose();
  fingers.clear();
  if (player) player.keyboardEnabled = false;
  game.engine.input.clear();
}
const caps = all("#keycaps button");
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
  play: (take, cinema) => void run({ kind: "replay", take, cinema }),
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
let cues = sheet.chart.auroraCues,
  index = 0;
let solo = false,
  edit = false,
  ready = false;
let viewTime = 0;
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
const showLevel = analysis(
  (center) => void run({ kind: "focus", center, automatic: false }),
);
const practiceWindow = setupPractice(
  () => ({
    notes: playable,
    duration,
    weak,
  }),
  (plan) => void run({ kind: "practice", plan }),
);
const showResults = resultPanel(
  () => practiceWindow(weak === undefined ? "peak" : "weak"),
  () => void play(false),
);
progressPanel({
  get: () => ({ chart: sheet.chart, key: songKey, six: options.six, level }),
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
      !playable.length && sheet.chart.notes.length
        ? "中央のノーツがありません。「6鍵のみ」を解除してください。"
        : "",
    );
  } else {
    sync();
    paint(session.ends ? session.end : viewTime, !session.ends);
  }
});
let playable = sheet.chart.notes;
function rebuild(request?: Request, offset = 0) {
  const part = selection(playable, duration, request ?? { kind: "manual" });
  if (!part) return false;
  cueByTime = new Map(cues.map((c) => [c.time, c]));
  tintAt = skyTrack(current());
  const notes = part.chosen.map((n) => {
    if (n.lane) return n;
    return { ...n, color: cueByTime.get(n.time)!.color };
  });
  resetPlayer();
  session = new PlaybackSession({ ...part, chosen: notes }, request, offset);
  return true;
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
  button("veryHard").title = sheet.chart.veryHard
    ? ""
    : "「譜面を編集」で HARD を複製して作成できます。";
  records.lock(!ready || session.playing || session.busy || edit);
  set("lightLabel", sheet.chart.background ? "成功時の光の色" : "空と光の色");
  $("title").classList.toggle(
    "longTitle",
    sheet.chart.metadata.title.length > 10,
  );
  caps.forEach((b, i) => {
    (b as HTMLButtonElement).disabled = solo
      ? i !== 0 && i !== 7
      : options.six && (i === 0 || i === 7);
  });
  set("title", sheet.chart.metadata.title);
  $("title").title = sheet.chart.metadata.title;
  document.title = "Aurora Rhythm — " + sheet.chart.metadata.title;
  set("tempo", sheet.chart.metadata.baseBpm + " BPM");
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
  $("showResults").hidden = !session.ends || edit || session.demo;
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
      session.busy ||
      session.playing ||
      (id === "veryHard" && !sheet.chart.veryHard) ||
      (id === "solo" && options.six) ||
      (id === "practice" && !playable.length) ||
      (id === "undo" && !sheet.layoutStatus(level).lights) ||
      (!cues.length && ["edit", "solo", "prev", "next"].includes(id));
  }
  for (const b of [...markers, ...swatches, ...shapes])
    b.disabled = !ready || session.busy || session.playing;
  button("go").disabled = !ready || session.busy || !playable.length;
  button("demo").disabled =
    !ready || session.busy || session.playing || !playable.length;
  set(
    "go",
    !ready || session.busy
      ? "準備中…"
      : session.playing
        ? "中断する"
        : edit
          ? "区間を試す"
          : session.ends
            ? "もう一度"
            : "演奏する",
  );
  set(
    "demo",
    session.playing
      ? session.replay
        ? "再生中"
        : session.demo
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
      : session.playing || session.ends
        ? session.replay
          ? "REPLAY"
          : session.training
            ? session.drill
              ? "PRACTICE　" +
                session.drill.rate.toFixed(2) +
                "×" +
                (session.drill.loop ? "　↻ " + session.drill.pass : "")
              : "PRACTICE"
            : session.demo
              ? "AUTOPLAY"
              : solo
                ? "AURORA ONLY"
                : mode() + " PLAY"
        : originalNumber(songKey)
          ? "ORIGINAL TRACK  /  " + originalNumber(songKey)
          : "LOCAL TRACK",
  );
  set(
    "trackText",
    edit
      ? "波形の印で場面を切り替え"
      : session.playing
        ? "曲に合わせて空の色が変化"
        : cues.length
          ? "光の印を選んで演出を編集"
          : "Space を置くと光を編集できます",
  );
  timeline();
}
function choose(i: number) {
  if (session.playing || session.busy || !ready) return;
  if (!cues.length) return;
  edit = true;
  index = (i + cues.length) % cues.length;
  idle();
}
function commitLights() {
  sheet.edit(
    level,
    { notes: layoutOf(sheet.chart, level).notes, auroraCues: cues },
    "lights",
  );
  songs.changed();
}
function change(patch: Partial<Cue>, commit = true) {
  if (session.playing || session.busy) return;
  cues = cues.map((c, i) => (i === index ? { ...c, ...patch } : c));
  if (commit) commitLights();
  rebuild();
  sync();
  preview();
  paint(viewTime, true);
  notice("この場面の光を更新しました。「保存」で譜面を書き出せます。");
}
function idle(message = "") {
  transport.stop();
  session.cancel();
  immersive(false);
  if (session.fromEditor) editor.open();
  previewStart = -1;
  previewShown = false;
  weak = undefined;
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
let weak: number | undefined;
const renderScore = scoreDisplay();
function paint(time: number, still = false) {
  const chartMs = still ? viewTime : time;
  const r = session.result;
  const tint = tintAt(still && edit ? cue().time + 800 : chartMs);
  document.documentElement.style.setProperty("--hot", tint);
  const pulses: Pulse[] = still
    ? []
    : scheduled(sheet.chart.background, chartMs);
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
    still || session.ends,
  );
  draw(r, chartMs, tint, solo, calm.checked, map, options);
  renderScore(session, cues, stones, edit);
  const at = still
    ? edit
      ? cue().time
      : 0
    : Math.min(duration, Math.max(session.start, time));
  $("needle").style.left = (at / duration) * 100 + "%";
  set("position", clock(at));
  if (session.replay) set("cinemaTime", clock(at) + " / " + clock(duration));
  judgmentDisplay(session, time, still);
}
function finish() {
  immersive(false);
  resetPlayer();
  transport.stop();
  document.body.classList.remove("playing");
  sync();
  paint(session.end);
  if (session.fromEditor) {
    idle("試奏が終了しました。");
    return;
  }
  if (edit) {
    idle("区間が終了しました。色や強さを変えてすぐに試せます。");
    return;
  }
  const r = session.result;
  if (session.drill?.loop) {
    void run({
      kind: "practice",
      plan: {
        ...session.drill,
        pass: session.drill.pass + 1,
        previous: r.points,
      },
    });
    return;
  }
  if (!session.demo)
    showResults(
      r,
      sheet.chart.metadata.title + "　·　" + mode(),
      session.replay
        ? "REPLAY"
        : session.training
          ? "PRACTICE　" + (session.drill?.rate ?? 1).toFixed(2) + "×"
          : "RESULT",
      names(),
      session.drill?.rate ?? 1,
    );
  if (session.replay) {
    notice("リプレイが終了しました。");
    return;
  }
  if (session.demo) {
    notice("お手本が終了しました。「もう一度」で手動演奏できます。");
    return;
  }
  const bad = r.hits
    .filter((h) => h.g > 0)
    .sort((a, b) => b.g - a.g || Math.abs(b.dt ?? 0) - Math.abs(a.dt ?? 0))[0];
  if (bad) {
    weak = r.ns[bad.id].n.time;
    set("retry", clock(weak) + " 付近を練習する →");
    $("retry").hidden = false;
  }
  const timed = r.hits.filter((e) => e.dt != null && e.g < 3);
  const mean =
    timed.reduce((v, h) => v + h.dt!, 0) /
    Math.max(1, timed.length) /
    (session.drill?.rate ?? 1);
  notice(
    timed.length
      ? "打鍵の平均は " +
          (Math.abs(mean) < 0.5
            ? "±0 ms"
            : Math.abs(Math.round(mean)) +
              " ms " +
              (mean > 0 ? "遅め" : "早め")) +
          "。" +
          (session.training ? "区間練習の結果です。" : "")
      : session.training
        ? "区間練習が終了しました。記録には残りません。"
        : "「お手本」でキーを押す位置を確認できます。",
  );
}
function play(automatic: boolean) {
  return run(
    edit
      ? { kind: "focus", center: cue().time, automatic }
      : { kind: automatic ? "demo" : "manual" },
  );
}
async function run(request: Request) {
  if (session.busy || !ready) return;
  if (session.playing) {
    idle("中断しました。");
    return;
  }
  const plan = request.kind === "practice" ? request.plan : undefined;
  records.clearBadge();
  const offset = Math.max(
    -200,
    Math.min(200, Math.round(+field("offset").value || 0)),
  );
  field("offset").value = String(offset);
  if (!rebuild(request, offset)) {
    idle("この区間にノーツがありません。");
    return;
  }
  const attempt = session;
  weak = undefined;
  $("retry").hidden = true;
  sync();
  notice("音源を準備中…");
  try {
    const lead = plan && plan.pass > 1 ? 800 : session.training ? 1250 : 1650;
    const started = await transport.play(
      session.start,
      session.stop,
      lead,
      plan?.rate,
    );
    if (attempt !== session) return;
    if (!started) return idle("再生を中断しました。");
    if (document.hidden) {
      idle("タブが非表示になったため中断しました。");
      return;
    }
    if (!attempt.begin()) return;
    if (!session.demo && !session.replay) sounds.prepare();
    player.keyboardEnabled = true;
    document.body.classList.add("playing");
    immersive(request.kind === "replay" && request.cinema);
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
        : (session.training ? "区間練習。" : "") +
            (session.replay
              ? "リプレイ再生中。"
              : session.demo
                ? "自動演奏中。"
                : "白い線でキーを押します。") +
            "Esc で中断。",
    );
    game.element.focus({ preventScroll: true });
    centerLanes();
  } catch {
    if (attempt !== session) return;
    idle(
      "音声を開始できませんでした。ブラウザで音声を許可して再試行してください。",
    );
  }
}
function interrupt() {
  if (session.playing || session.busy)
    idle("画面が非アクティブになったので中断しました。");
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
      session.demo ||
      session.replay ||
      (solo && keys[key] !== 0) ||
      (options.six && keys[key] === 0)
    )
      continue;
    if (session.input(key, edge.down, transport.time(edge.time)) && edge.down)
      tapped = true;
  }
  // A chord delivered in one update has a single attack.
  if (tapped) sounds.tap();
}
$("exitCinema").onclick = () => idle("鑑賞を終了しました。");
const dialog = $<HTMLDialogElement>("dialog");
setupBackup();
dialog.addEventListener("close", settings);
$("settings").onclick = () => {
  settings();
  dialog.showModal();
};
$("close").onclick = () => dialog.close();
$("go").onclick = () => void play(false);
$("demo").onclick = () => void play(true);
$("retry").onclick = () =>
  weak !== undefined &&
  void run({ kind: "focus", center: weak, automatic: false });
$("live").onclick = () => {
  edit = false;
  idle();
};
$("edit").onclick = () => choose(index);
function difficulty(next: Difficulty, fresh = false, keepMode = false) {
  const previous = level;
  if (options.six && next === "solo") next = "normal";
  level =
    (next === "solo" && !sheet.chart.auroraCues.length) ||
    (next === "veryHard" && !sheet.chart.veryHard)
      ? "full"
      : next;
  if (fresh || (level === "veryHard") !== (previous === "veryHard")) {
    const lastTime = keepMode ? cue()?.time : undefined;
    cues = layoutOf(sheet.chart, level).auroraCues;
    index = Math.max(
      0,
      cues.findIndex((c) => c.time === lastTime),
    );
    if (!cues.length) edit = false;
    editor.reset();
    markersForChart();
  }
  solo = level === "solo";
  playable = playNotes(sheet.chart, level, options.six);
  const rating = showLevel(
    playable,
    sheet.chart.metadata.title + "　·　" + mode(),
    duration,
  );
  records.select(songKey, sheet.chart, level, options.six, rating ?? 0);
}
for (const l of Object.keys(levels) as Difficulty[])
  $(l).onclick = () => {
    difficulty(l);
    idle();
  };
$("prev").onclick = () => choose(index - 1);
$("next").onclick = () => choose(index + 1);
$("undo").onclick = () => {
  if (!sheet.layoutStatus(level).lights || !sheet.move(level, "undo")) return;
  const prev = layoutOf(sheet.chart, level).auroraCues;
  const i = cues.findIndex((e, i) => e !== prev[i]);
  if (i >= 0) index = i;
  cues = prev;
  songs.changed();
  idle("直前の光の変更を戻しました。");
};
field("strength").oninput = () => {
  change({ strength: +field("strength").value }, false);
};
field("strength").onchange = () => {
  if (cues === layoutOf(sheet.chart, level).auroraCues) return;
  commitLights();
  sync();
};
// Editors see the selected layout. Exports, drafts and replays always use
// the complete document so editing one chart cannot overwrite the other.
const current = () => ({
  ...sheet.chart,
  ...layoutOf(sheet.chart, level),
  auroraCues: cues,
});
function saveChart() {
  let text: string;
  try {
    text = serializeChart(sheet.chart);
  } catch (e) {
    return (e as Error).message;
  }
  const file = new Blob([text], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download =
    (sheet.chart.metadata.title
      .replace(/[^\p{L}\p{N}_. -]/gu, "_")
      .slice(0, 100) || "Untitled") + ".arc";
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
    if (sheet.chart.veryHard || !sheet.chart.notes.length) return;
    sheet.duplicate(serializeChart);
    difficulty("veryHard");
    songs.changed();
    idle();
  },
  wave: () => wave,
  transport,
  export: saveChart,
  timingHistory: () => sheet.timingStatus,
  timing(edit) {
    if (typeof edit !== "string")
      serializeChart({ ...sheet.chart, timingPoints: edit });
    sheet.editTiming(edit);
    map = timelineMap(sheet.chart.timingPoints);
    layoutChanged();
  },
  history: () => sheet.layoutStatus(level),
  moveHistory(direction) {
    if (!sheet.move(level, direction)) return false;
    layoutChanged();
    return true;
  },
  apply(c) {
    serializeChart(updateLayout(sheet.chart, level, c));
    sheet.edit(level, c, "notes");
    layoutChanged();
  },
  play(ms) {
    edit = false;
    difficulty(level === "veryHard" ? "veryHard" : "full");
    void run({ kind: "editor", from: ms });
  },
});
function layoutChanged() {
  const c = layoutOf(sheet.chart, level);
  cues = c.auroraCues;
  songs.changed();
  index = Math.min(index, Math.max(0, cues.length - 1));
  if (!cues.length) edit = false;
  difficulty(level);
  markersForChart();
  idle(
    c.notes.length
      ? "配置を更新しました。「選曲」から自動保存を開けます。"
      : "「譜面を編集」で最初のノーツを配置してください。",
  );
}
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
  history: () => sheet.backgroundStatus,
  moveHistory(direction) {
    if (!sheet.moveBackground(direction)) return false;
    songs.changed();
    idle();
    return true;
  },
  apply(points) {
    sheet.editBackground(points);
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
  get: () => ({
    chart: sheet.chart,
    audio,
    key: songKey,
    name: songName,
    level,
  }),
  transport,
  notice,
  edit: () => editor.open(),
  canImport: () => !session.playing && !session.busy && edit,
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
    sheet = new ChartDocument(c);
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
  if (!session.playing && edit && fx.checked) preview();
  if (session.playing) game.element.focus({ preventScroll: true });
};
calm.onchange = () => {
  settings();
  if (!session.playing)
    paint(session.ends ? session.end : viewTime, !session.ends);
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
        const at = transport.time(e.timeStamp / 1000) - session.correction;
        const lockedUntil = holdUntil(keys[key.name], at);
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
        const finger = fingers.get(e.pointerId);
        if (!finger || !session.playing) return;
        const over = document
          .elementFromPoint(e.clientX, e.clientY)
          ?.closest("button");
        if (!over || !caps.includes(over)) return;
        const at = transport.time(e.timeStamp / 1000) - session.correction;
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
          const time = transport.time(stamp / 1000) - session.correction;
          finger.source.set(finger.key, false, stamp / 1000);
          finger.source.set(key, true, stamp / 1000);
          finger.key = key;
          finger.stamp = stamp;
          finger.lockedUntil = holdUntil(keys[key.name], time);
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
  draw = highway(scene, caps);
  setupFullscreen(game.element, signal, timeline);
  window.addEventListener("blur", interrupt, { signal });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.code === "Escape" && session.drill && session.busy) {
        idle("区間練習を中断しました。");
        return;
      }
      if (
        e.code === "Escape" &&
        session.playing &&
        session.replay &&
        !$("cinemaBar").hidden
      )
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
      if (ready && !session.playing)
        paint(session.ends ? session.end : viewTime, !session.ends);
    },
    { signal },
  );
  onDispose(() => sounds.dispose());
  onDispose(() => transport.dispose());
  onUpdate(() => {
    if (!ready) return;
    if (!session.playing) {
      if (document.querySelector("dialog[open]")) return;
      const now = performance.now();
      if (!calm.checked && now - previousTick > (previewShown ? 35 : 86)) {
        previousTick = now;
        const pulses: Pulse[] = [];
        if (edit && previewShown && fx.checked) {
          if (now - previewStart > 1600) previewShown = false;
          else pulses.push({ cue: cue(), age: now - previewStart, grade: 0 });
        }
        const tint = tintAt(
          edit ? cue().time + 800 : session.ends ? session.end : viewTime,
        );
        sky.paint(now * 0.55, tint, pulses, false);
      }
      return;
    }
    readControls();
    if (!session.playing) return;
    if (!transport.active) {
      interrupt();
      return;
    }
    const completed = session.advance(transport.time());
    if (completed) void records.save(completed.events, completed.result);
    if (session.ends) return finish();
    if (!session.demo && !session.replay)
      sounds.judgments(session.result.hits, session.time - session.correction);
    paint(session.time);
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
