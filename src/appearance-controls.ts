import { type Appearance, defaultAppearance } from "./appearance.ts";
import { $, button, field } from "./ui.ts";

export function setupAppearance(a: Appearance, commit: () => void) {
  const preview = $("linePreview");
  const left = field("leftColor"),
    right = field("rightColor");
  const shape = $<HTMLSelectElement>("noteShape"),
    palette = $<HTMLSelectElement>("notePalette");
  const timing = $<HTMLSelectElement>("timingPosition"),
    size = $<HTMLSelectElement>("noteSize");
  const reactive = field("reactive");
  function refresh() {
    left.value = a.left;
    right.value = a.right;
    shape.value = a.shape;
    palette.value = a.palette;
    timing.value = a.timing;
    size.value = String(a.size);
    reactive.checked = a.reactive;
    $("noteColors").hidden = a.palette === "chart";
    $("rightLabel").hidden = a.palette !== "hands";
    $("leftName").textContent = a.palette === "single" ? "ノーツ色" : "左側";
    preview.dataset.shape = a.shape;
    preview.style.setProperty("--note-scale", String(a.size / 100));
    preview.style.setProperty(
      "--left",
      a.palette === "chart" ? "#8af7f3" : a.left,
    );
    preview.style.setProperty(
      "--right",
      a.palette === "chart"
        ? "#c9a5ff"
        : a.palette === "hands"
          ? a.right
          : a.left,
    );
    $("flash").dataset.position = preview.dataset.position = a.timing;
  }
  for (const input of [left, right, shape, palette, timing, size, reactive]) {
    input.oninput = () => {
      Object.assign(a, {
        left: left.value,
        right: right.value,
        shape: shape.value,
        palette: palette.value,
        size: +size.value,
        timing: timing.value,
        reactive: reactive.checked,
      });
      refresh();
      commit();
    };
  }
  button("appearanceReset").onclick = () => {
    Object.assign(a, defaultAppearance, { reactive: a.reactive });
    refresh();
    commit();
  };
  refresh();
}
