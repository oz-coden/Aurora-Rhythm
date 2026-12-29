import { $, button, clock, field, set } from "./ui.ts";
import type { PlaybackSession, Request } from "./session.ts";
import type { Transport } from "./transport.ts";

export function pauseControls(
  transport: Transport,
  host: {
    current: () => PlaybackSession;
    reset: () => void;
    enable: () => void;
    restart: (request: Request) => void;
    exit: (message: string) => void;
  },
) {
  const panel = $<HTMLDialogElement>("pausePanel");
  const slider = field("pauseSlider"),
    wave = field("demoSeek");
  let generation = 0;
  let dragging = false;
  const controls = panel.querySelectorAll<HTMLButtonElement | HTMLInputElement>(
    "button, input",
  );
  panel.oncancel = (event) => event.preventDefault();

  function position() {
    const time = slider.valueAsNumber;
    set("pausePosition", clock(time));
    slider.setAttribute("aria-valuetext", clock(time));
  }
  slider.oninput = position;
  slider.onkeydown = (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    slider.valueAsNumber += event.key === "ArrowLeft" ? -1000 : 1000;
    position();
  };
  for (const [id, delta] of [
    ["backFive", -5000],
    ["forwardFive", 5000],
  ] as const)
    button(id).onclick = () => {
      slider.valueAsNumber += delta;
      position();
    };

  function show(message: string) {
    const s = host.current();
    const demo = s.request?.kind === "demo";
    set(
      "pauseKind",
      demo
        ? "AUTOPLAY"
        : s.replay
          ? "REPLAY"
          : s.training
            ? "PRACTICE"
            : "PAUSE",
    );
    set("pauseSong", $("title").textContent ?? "");
    set("pauseEnd", "/ " + clock(s.stop));
    $("pauseSeek").hidden = !demo;
    slider.max = String(s.stop);
    slider.valueAsNumber = Math.min(s.stop, s.resumeAt);
    position();
    set(
      "pauseHint",
      message +
        (demo || s.replay
          ? ""
          : "長押し中のキーはカウント中に押し直してください。"),
    );
    set("restartPlay", s.training ? "区間の最初から" : "最初から");
    for (const b of controls) b.disabled = false;
    if (!panel.open) panel.showModal();
  }
  function pause(message = "") {
    const s = host.current();
    if (!s.playing && !s.paused && !s.busy) return;
    if (panel.open && !button("continuePlay").disabled) return;
    if (s.busy || s.fromEditor || (s.demo && s.training)) {
      host.exit(message || "試聴を終了しました。");
      return;
    }
    if (s.playing) s.pause();
    generation++;
    dragging = false;
    host.reset();
    transport.pause();
    show(message);
  }

  async function resume(target?: number) {
    const s = host.current();
    if (!s.paused) return;
    const token = ++generation;
    if (panel.open) {
      for (const b of controls) b.disabled = true;
      set("pauseHint", "音源を準備中…");
    }
    try {
      // A pause can also land in the final judgment window, after the clip.
      const from = Math.min(target ?? s.resumeAt, s.stop - 1);
      const ok = await transport.play(
        from,
        s.stop,
        s.demo || s.replay ? 0 : 2000,
        s.drill?.rate,
        s.request?.kind === "demo" ? "demo" : "clip",
      );
      if (token !== generation || s !== host.current()) return;
      if (!ok || document.hidden || !s.resume(target)) {
        pause("再開できませんでした。");
        return;
      }
      panel.close();
      host.enable();
    } catch {
      if (token === generation && s === host.current())
        pause("音声を開始できませんでした。");
    }
  }
  button("continuePlay").onclick = () =>
    void resume($("pauseSeek").hidden ? undefined : slider.valueAsNumber);
  button("endPlay").onclick = () => {
    panel.close();
    host.exit("演奏を終了しました。");
  };
  button("restartPlay").onclick = () => {
    const request = host.current().request;
    panel.close();
    if (request) host.restart(request);
  };

  // Only seek once on release, even when the drag spans many frames.
  wave.oninput = () => {
    dragging = true;
    set("position", clock(wave.valueAsNumber));
  };
  wave.onpointercancel = () => {
    dragging = false;
  };
  wave.onchange = () => {
    dragging = false;
    const s = host.current();
    if (!s.playing || s.request?.kind !== "demo") return;
    s.pause();
    transport.pause();
    host.reset();
    void resume(wave.valueAsNumber);
  };
  return {
    pause,
    sync(s: PlaybackSession) {
      dragging = false;
      wave.hidden = !s.playing || s.request?.kind !== "demo";
      wave.max = String(s.stop);
    },
    tick(time: number) {
      if (wave.hidden) return;
      if (dragging) {
        set("position", clock(wave.valueAsNumber));
        $("needle").style.left =
          (100 * wave.valueAsNumber) / Number(wave.max) + "%";
      } else wave.valueAsNumber = Math.max(0, time);
      wave.setAttribute("aria-valuetext", clock(wave.valueAsNumber));
    },
  };
}
