import type { Game } from "@simpludify/web";
import { mixSettings } from "./feedback.ts";
import { calibrate } from "./calibrate.ts";
import { setupBackup } from "./backup.ts";
import { loadSettings, saveSettings } from "./storage.ts";
import { $, field, panelSwitch, set } from "./ui.ts";

export function playPreferences(
  game: Game,
  on: {
    volume: (value: number) => void;
    effects: (enabled: boolean) => void;
    motion: () => void;
  },
) {
  const calm = field("calm"),
    quickFinish = field("quickFinish"),
    fx = field("effects"),
    gain = field("volume"),
    offsetField = field("offset");
  const prefs = loadSettings({
    calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
    effects: true,
    offset: 0,
    volume: +gain.value,
  });
  mixSettings("strike", prefs.strike, settings);
  mixSettings("verdict", prefs.verdict, settings);
  calm.checked = prefs.calm;
  quickFinish.checked = prefs.quickFinish ?? false;
  quickFinish.onchange = settings;
  const alerts = field("awardAlerts");
  alerts.checked = prefs.awardAlerts ?? true;
  alerts.onchange = settings;
  fx.checked = prefs.effects;
  gain.value = String(prefs.volume);
  offsetField.value = String(prefs.offset);
  function offsetMs() {
    const offset = Math.max(
      -200,
      Math.min(200, Math.round(+offsetField.value || 0)),
    );
    offsetField.value = String(offset);
    return offset;
  }
  function settings() {
    const ok = saveSettings({
      volume: +gain.value,
      strike: +field("strike").value,
      verdict: +field("verdict").value,
      offset: offsetMs(),
      calm: calm.checked,
      effects: fx.checked,
      quickFinish: quickFinish.checked,
      awardAlerts: alerts.checked,
    });
    set("prefStatus", ok ? "" : "設定はこのタブ内のみ有効です。");
  }
  offsetField.onchange = settings;
  const dialog = $<HTMLDialogElement>("dialog");
  setupBackup();
  dialog.addEventListener("close", settings);
  $("settings").onclick = () => {
    settings();
    resetSettings();
    dialog.showModal();
  };
  $("close").onclick = () => dialog.close();
  const cancelCalibration = calibrate(
    game,
    dialog,
    () => +gain.value / 100,
    (v) => {
      offsetField.value = String(v);
      settings();
    },
  );
  const resetSettings = panelSwitch("settingsSwitch", (panel) => {
    if (panel !== "soundPrefs") cancelCalibration();
  });
  gain.oninput = () => {
    on.volume(+gain.value / 100);
    settings();
  };
  fx.onchange = () => {
    settings();
    on.effects(fx.checked);
  };
  calm.onchange = () => {
    settings();
    on.motion();
  };
  return {
    offsetMs,
    get quickFinish() {
      return quickFinish.checked;
    },
    get volume() {
      return +gain.value / 100;
    },
    get effects() {
      return fx.checked;
    },
    get calm() {
      return calm.checked;
    },
  };
}
