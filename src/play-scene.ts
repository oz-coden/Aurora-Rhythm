import { type Game, type ActionController, KeyCode } from "@simpludify/web";
import type { Controls } from "./controls.ts";
import type { PlaybackSession } from "./session.ts";
import type { Transport } from "./transport.ts";
import type { playStage } from "./play-stage.ts";
import { setupFullscreen } from "./fullscreen.ts";
import {
  bindPointers,
  pad,
  applyControls,
  readControls,
} from "./play-input.ts";
import { $, all } from "./ui.ts";

export function playScene(
  game: Game,
  options: Controls,
  transport: Transport,
  stage: ReturnType<typeof playStage>,
  host: {
    current: () => PlaybackSession;
    idle: (message: string) => void;
    timeline: () => void;
    resize: () => void;
    update: () => void;
    dispose: () => void;
  },
) {
  const { current, idle, timeline } = host;
  let player: ActionController<typeof pad>;
  let resetPointers: (() => void) | undefined;
  function reset() {
    resetPointers?.();
    if (player) player.keyboardEnabled = false;
    game.engine.input.clear();
  }
  const caps = all("#keycaps button");

  function interrupt() {
    const session = current();
    if (session.playing || session.busy)
      idle("画面が非アクティブになったので中断しました。");
  }
  const rebind = () => applyControls(player, options, caps, game.element);
  const timeAt = (seconds?: number) => transport.time(seconds);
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
    rebind();
    resetPointers = bindPointers(scene, player, caps, signal, current, timeAt);
    stage.attach(scene, caps);
    setupFullscreen(game.element, signal, timeline);
    window.addEventListener("blur", interrupt, { signal });
    window.addEventListener(
      "keydown",
      (e) => {
        const session = current();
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
        stage.resize();
        timeline();

        host.resize();
      },
      { signal },
    );
    onDispose(host.dispose);
    onDispose(() => transport.dispose());
    onUpdate(host.update);
  });
  window.addEventListener("pagehide", () => game.dispose(), { once: true });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload();
  });
  return {
    caps,
    reset,
    rebind,
    interrupt,
    enable() {
      player.keyboardEnabled = true;
    },
    read(solo: boolean) {
      return readControls(player, current(), timeAt, solo, options.six);
    },
  };
}
