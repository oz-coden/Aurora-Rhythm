import { $, button, selected } from "./ui.ts";

const touchLandscape = matchMedia(
  "(orientation: landscape) and (pointer: coarse)",
);

export function syncStage() {
  const body = document.body;
  const playing = body.matches(".playing:not(.editing, .cinema)");
  const wide = playing && touchLandscape.matches;
  body.classList.toggle("widePlay", wide);
  body.classList.toggle(
    "focusPlay",
    wide ||
      (playing && button("fullscreen").getAttribute("aria-pressed") === "true"),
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
  touchLandscape.addEventListener(
    "change",
    () => {
      if (document.body.classList.contains("playing")) sync();
    },
    { signal },
  );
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
  // The engine renders at 8:9. On wide screens, keep its pixel budget
  // close to the visible board area instead of rendering a tall buffer.
  // Scale only the surface. Key targets and judgment text stay in CSS pixels.
  const resize = new ResizeObserver(([{ contentRect: r }]) => {
    if (!r.width || !r.height) return;
    const width = Math.min(
      r.width,
      Math.ceil(Math.sqrt((r.width * r.height * 8) / 9)),
    );
    $("keycaps").style.setProperty("--board-height", r.height + "px");
    surface.style.setProperty("--lane-width", width + "px");
    surface.style.setProperty("--lane-x", String(r.width / width));
    surface.style.setProperty("--lane-y", String((8 * r.height) / (9 * width)));
  });
  resize.observe($("board"));
  signal.addEventListener("abort", () => resize.disconnect(), { once: true });
}
