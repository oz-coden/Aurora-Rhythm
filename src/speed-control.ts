import { minSpeed, maxSpeed, speedStep, travelMs } from "./judgment-line.ts";
import { $, button, field, set } from "./ui.ts";

export function setupSpeed(
  options: { speed: number; lineGap: number },
  commit: () => void,
) {
  const input = field("speed"),
    down = button("speedDown"),
    up = button("speedUp");
  input.min = String(minSpeed / 100);
  input.max = String(maxSpeed / 100);
  input.step = String(speedStep / 100);

  function preview(speed: number) {
    down.disabled = speed <= minSpeed;
    up.disabled = speed >= maxSpeed;
    const ms = travelMs(speed, options.lineGap);
    set("speedValue", "到達 約" + Math.round(ms) + " ms");
    $("linePreview").style.setProperty("--travel", ms + "ms");
  }
  function refresh() {
    input.value = (options.speed / 100).toFixed(2);
    preview(options.speed);
  }
  function clamp(speed: number) {
    return Math.max(minSpeed, Math.min(maxSpeed, speed));
  }
  function change(speed: number) {
    if (speed === options.speed) return refresh();
    options.speed = speed;
    commit();
  }
  function read() {
    const n = input.valueAsNumber;
    if (!Number.isFinite(n)) return options.speed;
    return clamp(Math.round(n * (100 / speedStep)) * speedStep);
  }
  // Let the user finish typing a decimal before formatting or saving it.
  input.oninput = () => preview(read());
  input.onblur = () => change(read());
  input.onkeydown = (e) => {
    if (e.key === "Enter") input.blur();
  };

  let timer = 0;
  function stop() {
    window.clearTimeout(timer);
  }
  function bind(b: HTMLButtonElement, delta: number) {
    let repeated = false;
    function step() {
      if (!b.disabled) change(clamp(options.speed + delta));
    }
    function repeat() {
      if (b.disabled) return;
      repeated = true;
      step();
      timer = window.setTimeout(repeat, 80);
    }
    b.onpointerdown = (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      input.blur();
      stop();
      repeated = false;
      b.setPointerCapture(e.pointerId);
      timer = window.setTimeout(repeat, 400);
    };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = stop;
    b.onclick = (e) => {
      if (!repeated || e.detail === 0) step();
    };
  }
  bind(down, -speedStep);
  bind(up, speedStep);
  window.addEventListener("blur", stop);
  document.addEventListener("visibilitychange", stop);
  $("dialog").addEventListener("close", stop);
  return refresh;
}
