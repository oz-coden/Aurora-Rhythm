import { $, button, selected } from "./ui.ts";

export function syncStage() {
  const body = document.body;
  body.classList.toggle(
    "focusPlay",
    body.matches(".playing:not(.editing, .cinema)") &&
      button("fullscreen").getAttribute("aria-pressed") === "true",
  );
}

export function centerLanes() {
  if (
    document.body.matches(".playing:not(.focusPlay, .cinema)") &&
    matchMedia("(max-width:860px)").matches
  )
    document.querySelector(".highway")?.scrollIntoView({ block: "center" });
}

export function setupFullscreen(
  surface: HTMLElement,
  signal: AbortSignal,
  redrawTimeline: () => void,
) {
  const toggle = button("fullscreen");
  const root = document.documentElement;
  let fallback = false;

  function sync() {
    const active = document.fullscreenElement === root || fallback;
    selected(toggle, active);
    toggle.title = !active
      ? "全画面表示"
      : fallback
        ? "レーンの拡大を解除"
        : "全画面を終了";
    toggle.setAttribute("aria-label", toggle.title);
    $("screenHint").hidden = !fallback;
    syncStage();
    redrawTimeline();
    if (document.body.classList.contains("playing")) {
      surface.focus({ preventScroll: true });
      centerLanes();
    }
  }
  document.addEventListener(
    "fullscreenchange",
    () => {
      fallback = false;
      sync();
    },
    { signal },
  );
  toggle.addEventListener(
    "click",
    async () => {
      toggle.disabled = true;
      try {
        if (document.fullscreenElement === root) {
          // The browser may already be leaving fullscreen via its own controls.
          await document.exitFullscreen().catch(() => {});
        } else if (fallback) fallback = false;
        else {
          try {
            await root.requestFullscreen({ navigationUI: "hide" });
          } catch {
            // Embedded players and some mobile browsers disallow fullscreen.
            fallback = true;
          }
        }
      } finally {
        toggle.disabled = false;
        sync();
      }
    },
    { signal },
  );
  // Keep the engine's 8:9 viewport aligned with the touch keys even when
  // landscape leaves less vertical space. Judgment text stays unscaled.
  const resize = new ResizeObserver(([{ contentRect: r }]) => {
    if (r.width && r.height)
      surface.style.setProperty(
        "--lane-scale",
        String((8 * r.height) / (9 * r.width)),
      );
  });
  resize.observe($("board"));
  signal.addEventListener("abort", () => resize.disconnect(), { once: true });
}
