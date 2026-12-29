import { authored, completedSong, unlock } from "./achievements.ts";
import { awardPanel } from "./award-panel.ts";
import { songAudio } from "./song-audio.ts";
import { ChartDocument } from "./document.ts";
import { PlaybackSession, selection, type Request } from "./session.ts";
import { assigned, controls, setupControls, keyLabel } from "./controls.ts";
import { centerLanes } from "./fullscreen.ts";
import { showComparison } from "./result-details.ts";
import { resultPanel, progressPanel } from "./records-ui.ts";
import { setupPractice } from "./practice.ts";
import { feedback } from "./feedback.ts";
import { tutorial } from "./tutorial.ts";
import { chartLabel } from "./results.ts";
import { analysis } from "./analysis.ts";
import { backdrop } from "./backdrop.ts";
import {
  updateLayout,
  resolveDifficulty,
  playNotes,
  layoutOf,
  levels,
  type Difficulty,
} from "./performance.ts";
import { replays } from "./replays.ts";
import { serializeChart } from "./chart.ts";
import { setlist, originalNumber } from "./setlist.ts";
import { $, clock, set } from "./ui.ts";
import { chartEditor } from "./editor.ts";
import { timelineMap } from "./timing.ts";
import { Game, RenderMode } from "@simpludify/web";
import { pauseControls } from "./pause.ts";
import { playScene } from "./play-scene.ts";
import { performanceLights } from "./light.ts";
import { type Chart, type Cue } from "./rules.ts";
import { waveform } from "./waveform.ts";
import { Transport, chartWave, type Track } from "./transport.ts";
import { playPreferences } from "./play-preferences.ts";
import { playStage } from "./play-stage.ts";
import { syncPlayView } from "./play-view.ts";
import { lightPanel } from "./light-panel.ts";
import { playingHint, resultHint } from "./play-status.ts";
declare const MUSIC: string, SAMPLE: Chart, PEAKS: number[];
let songKey = "afterglow",
  songName = "Afterglow.mp3";
const options = controls();
const names = () => options.codes.map(keyLabel);
const mirrored = () => options.mirror && level !== "solo";
const mode = () => chartLabel(level, options.six, mirrored());
let level: Difficulty = "full";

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
const game = new Game({
  renderMode: RenderMode.OnDemand,
  parent: $("board"),
  assets: { cacheEntries: 0 },
  resolution: { width: 640, height: 720 },
  pixelRatio: Math.min(devicePixelRatio, 1.5),
});
game.element.setAttribute(
  "aria-label",
  "演奏面。Space は左右の光を同時に演奏。Esc で一時停止。",
);
const records = replays({
  play: (take, cinema) => void run({ kind: "replay", take, cinema }),
});
const awards = awardPanel(records.summaries);
let beforePlay: ReturnType<typeof awards.start>;
const sounds = feedback(game);
tutorial(options, sounds);

const prefs = playPreferences(game, {
  volume: (value) => transport.levelTo(value),
  effects(enabled) {
    if (!session.playing && edit && enabled) stage.preview();
    if (session.playing) game.element.focus({ preventScroll: true });
  },
  motion() {
    if (!session.playing) repaint();
  },
});
const transport = new Transport(game, MUSIC, prefs.volume);
const stage = playStage(options, prefs, SAMPLE);
let cues = sheet.chart.auroraCues,
  index = 0;
let edit = false,
  ready = false;
let viewTime = 0;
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
  (center) => practiceWindow(center ?? (weak === undefined ? "peak" : "weak")),
  () => void run(session.retrySection ?? { kind: "manual" }),
);
progressPanel({
  get: () => ({
    chart: sheet.chart,
    key: songKey,
    six: options.six,
    mirror: options.mirror,
    level,
  }),
  summaries: records.summaries,
  updateAwards: awards.update,
  select: (next) => {
    difficulty(next);
    idle();
  },
});
const bindings = setupControls(options, (changed) => {
  if (!ready) return;
  scene.rebind();
  if (changed) {
    difficulty(level);
    idle(
      !playable.length && sheet.chart.notes.length
        ? "中央のノーツがありません。「6鍵のみ」を解除してください。"
        : "",
    );
  } else {
    sync();
    repaint();
  }
});
let playable = sheet.chart.notes;
function rebuild(request?: Request, offset = 0) {
  // Editor trials follow the authored lanes, even when play is mirrored.
  const notes =
    request?.kind === "editor" && mirrored()
      ? playNotes(sheet.chart, level, options.six)
      : playable;
  const part = selection(notes, duration, request ?? { kind: "manual" });
  if (!part) return false;
  const lightsForPlay = performanceLights(current(), part.chosen);
  stage.prepare(lightsForPlay);
  scene.reset();
  session = new PlaybackSession(
    { ...part, chosen: lightsForPlay.notes },
    request,
    offset,
  );
  return true;
}

const lights = lightPanel(choose, change, () => {
  if (cues === layoutOf(sheet.chart, level).auroraCues) return;
  commitLights();
  sync();
});
function timeline() {
  lights.timeline(wave, duration, stage.tintAt, cues, edit ? index : -1);
}
function sync() {
  const locked = syncPlayView({
    chart: sheet.chart,
    level,
    options,
    ready,
    edit,
    session,
    original: originalNumber(songKey),
    count: playable.length,
    canUndo: sheet.layoutStatus(level).lights,
    caps: scene.caps,
    hasCues: !!cues.length,
  });
  pauseUI.sync(session);
  records.lock(locked || edit);
  lights.sync(cues, index, locked);
  timeline();
}
function paint(time: number, still = false) {
  stage.paint(session, time, {
    still,
    map,
    solo: level === "solo",
    index: edit ? index : -1,
    stones: lights.stones,
  });
}
function repaint() {
  paint(session.ends ? session.end : viewTime, !session.ends);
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
  stage.preview();
  paint(viewTime, true);
  notice("光を更新しました。");
}
function idle(message = "") {
  transport.stop();
  session.cancel();
  immersive(false);
  if (session.fromEditor) editor.open();
  stage.clearPreview();
  weak = undefined;
  $("retry").hidden = true;
  document.body.classList.remove("playing");
  rebuild();
  sync();
  notice(message);
  viewTime = edit ? cue().time - 1040 : 660;
  paint(viewTime, true);
}
let weak: number | undefined;
function finish() {
  immersive(false);
  scene.reset();
  transport.stop();
  document.body.classList.remove("playing");
  sync();
  paint(session.end);
  if (session.fromEditor) {
    idle("試奏が終了しました。");
    return;
  }
  if (edit) {
    idle("試聴終了");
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
      !!session.retrySection,
    );
  if (!session.demo && matchMedia("(max-width: 860px)").matches)
    $("showResults").scrollIntoView({ block: "nearest" });
  if (session.replay) {
    notice("リプレイが終了しました。");
    return;
  }
  if (session.demo) {
    if (session.request?.kind === "demo" && !session.skipped && unlock("watch"))
      void awards.special("watch");
    notice("お手本終了");
    return;
  }
  const hint = resultHint(session);
  weak = hint.weak;
  if (weak !== undefined) {
    set("retry", clock(weak) + " 付近を練習する →");
    $("retry").hidden = false;
  }
  notice(hint.message);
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
  if (session.playing) return pauseUI.pause();
  if (request.kind === "manual")
    request = { ...request, quickFinish: prefs.quickFinish };
  const plan = request.kind === "practice" ? request.plan : undefined;
  records.clearBadge();
  const offset = prefs.offsetMs();
  if (!rebuild(request, offset)) {
    idle("この区間にノーツがありません。");
    return;
  }
  const attempt = session;
  beforePlay = awards.start(request.kind === "manual");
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
      request.kind === "demo" ? "demo" : "clip",
    );
    if (attempt !== session) return;
    if (!started) return idle("再生を中断しました。");
    if (document.hidden) {
      idle("タブが非表示になったため中断しました。");
      return;
    }
    if (!attempt.begin()) return;
    if (!session.demo && !session.replay) sounds.prepare();
    scene.enable();
    document.body.classList.add("playing");
    immersive(request.kind === "replay" && request.cinema);
    sync();
    notice(playingHint(session));
    game.element.focus({ preventScroll: true });
    centerLanes();
  } catch {
    if (attempt !== session) return;
    idle(
      "音声を開始できませんでした。ブラウザで音声を許可して再試行してください。",
    );
  }
}
$("exitCinema").onclick = () => idle("鑑賞を終了しました。");
$("go").onclick = () => void play(false);
$("demo").onclick = () => void play(true);
$("retry").onclick = () =>
  weak !== undefined &&
  void run({ kind: "focus", center: weak, automatic: false });
const editors = $<HTMLDialogElement>("editors");
$("openEditors").onclick = () => editors.showModal();
// Close before the chosen editor opens so focus returns to the launcher.
editors.addEventListener(
  "click",
  (event) => {
    if ((event.target as Element).closest("button")) editors.close();
  },
  true,
);
$("live").onclick = () => {
  edit = false;
  idle();
};
$("edit").onclick = () => choose(index);
function difficulty(next: Difficulty, fresh = false, keepMode = false) {
  const previous = level;
  level = resolveDifficulty(sheet.chart, next, options.six);
  if (fresh || (level === "veryHard") !== (previous === "veryHard")) {
    const lastTime = keepMode ? cue()?.time : undefined;
    cues = layoutOf(sheet.chart, level).auroraCues;
    index = Math.max(
      0,
      cues.findIndex((c) => c.time === lastTime),
    );
    if (!cues.length) edit = false;
    editor.reset();
    lights.reset(cues, duration);
  }

  playable = playNotes(sheet.chart, level, options.six, mirrored());
  const rating = showLevel(
    playable,
    sheet.chart.metadata.title + "　·　" + mode(),
    duration,
  );
  records.select(
    songKey,
    sheet.chart,
    level,
    options.six,
    rating ?? 0,
    mirrored(),
  );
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
// Editors see the selected layout. Exports, drafts and replays always use
// the complete document so editing one chart cannot overwrite the other.
const current = () => ({
  ...sheet.chart,
  ...layoutOf(sheet.chart, level),
  auroraCues: cues,
});
const selectedTrack = () => ({
  chart: sheet.chart,
  audio,
  key: songKey,
  name: songName,
  level,
});
let peaks = PEAKS;
const sound = songAudio(selectedTrack, (ms) => {
  transport.songOffset = ms;
  wave = chartWave(
    peaks,
    audio ? audio.value!.duration * 1000 : SAMPLE.chartEndTime,
    duration,
    ms,
  );
  if (ready) timeline();
});
sound.select();
const saveChart = () => sound.save(songs.exported);
const editor = chartEditor({
  get: current,
  metadata(fields) {
    sheet.editMetadata(fields, serializeChart);
    songs.changed();
    difficulty(level);
    sync();
  },
  advanced: () => level === "veryHard",
  six: () => options.six,
  names,
  bindings: () => options.codes.map((_, i) => assigned(options, i)),
  correction: prefs.offsetMs,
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
  share: sound.share,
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
    const before = sheet.chart;
    sheet.edit(level, c, "notes");
    void authored(songKey, before, sheet.chart, level).then((fresh) => {
      if (fresh) void awards.special("create");
    });
    layoutChanged();
  },
  play(from, to) {
    prepareEditor();
    void run({ kind: "editor", from, to });
  },
});
function layoutChanged() {
  const c = layoutOf(sheet.chart, level);
  cues = c.auroraCues;
  songs.changed();
  index = Math.min(index, Math.max(0, cues.length - 1));
  if (!cues.length) edit = false;
  difficulty(level);
  lights.reset(cues, duration);
  idle(
    c.notes.length ? "" : "「譜面を編集」で最初のノーツを配置してください。",
  );
}
$("save").onclick = () => notice(saveChart());
function prepareEditor() {
  edit = false;
  difficulty(level === "veryHard" ? "veryHard" : "full");
}
$("chartEdit").onclick = () => {
  prepareEditor();
  idle();
  editor.open();
};
const skyEditor = backdrop({
  get: current,
  calm: () => prefs.calm,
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
  get: selectedTrack,
  transport,
  notice,
  edit: () => editor.open(),
  canImport: () => !session.playing && !session.busy && edit,
  six: () => options.six,
  toggleSix: bindings.toggle,
  apply({ chart: c, audio: buffer, key, name, level: next }, keepMode) {
    const nextWave =
      buffer === audio
        ? peaks
        : buffer
          ? waveform(buffer.value!)
          : PEAKS;
    const nextMap = timelineMap(c.timingPoints);
    transport.select(buffer);
    audio = buffer;
    sheet = new ChartDocument(c);
    duration = c.chartEndTime;
    peaks = nextWave;
    map = nextMap;
    edit = keepMode && edit;
    songKey = key;
    songName = name;
    sound.select();
    difficulty(next, true, keepMode);
    idle(
      playable.length
        ? "譜面を読み込みました。"
        : "「編集」からノーツを追加してください。",
    );
  },
});
const pauseUI = pauseControls(transport, {
  current: () => session,
  reset: () => scene.reset(),
  enable() {
    scene.enable();
    game.element.focus({ preventScroll: true });
    centerLanes();
  },
  restart: (request) => void run(request),
  exit: idle,
});
const scene = playScene(game, options, transport, stage, {
  current: () => session,
  idle,
  pause: pauseUI.pause,
  timeline,
  resize() {
    if (session.paused) paint(session.resumeAt);
    else if (ready && !session.playing) repaint();
  },
  dispose: () => sounds.dispose(),
  update() {
    if (!ready || session.paused) return;
    if (!session.playing) {
      stage.idleFrame(session, edit ? index : -1, viewTime);
      return;
    }
    const input = scene.read(level === "solo");
    if (input === "interrupt") return pauseUI.pause();
    if (input === "tap") sounds.tap();
    if (!transport.active) {
      scene.interrupt();
      return;
    }
    const completed = session.advance(transport.time());
    if (completed) {
      const finished = session;
      const baseline = beforePlay;
      void Promise.all([
        records.save(completed.events, completed.result),
        completedSong(songKey, sheet.chart, level, completed.result),
      ]).then(([comparison]) => {
        if (finished === session && comparison) showComparison(comparison);
        if (baseline) void awards.finished(baseline, () => finished === session);
      });
    }
    if (session.ends) return finish();
    if (!session.demo && !session.replay)
      sounds.judgments(session.result.hits, session.time - session.correction);
    paint(session.time);
    pauseUI.tick(session.time);
  },
});
game
  .run("play")
  .then(() => {
    ready = true;
    difficulty(level);
    lights.reset(cues, duration);
    idle();
  })
  .catch((e) => {
    notice("起動できません。PC 版 Chrome で開き直してください。");
    console.error(e);
    game.dispose();
  });
