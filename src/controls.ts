import {
  defaultLine,
  validLine,
  laneHeight,
  type LineSettings,
} from "./judgment-line.ts";
import {
  defaultAppearance,
  validAppearance,
  type Appearance,
} from "./appearance.ts";
import { setupAppearance } from "./appearance-controls.ts";
import { KeyCode } from "@simpludify/web";
import { $, button, field, selected, set } from "./ui.ts";

const defaults: KeyCode[] = [
  "Space",
  "KeyS",
  "KeyD",
  "KeyF",
  "KeyJ",
  "KeyK",
  "KeyL",
];
const key = "aurora.controls.1";
export type Controls = LineSettings & {
  six: boolean;
  mirror: boolean;
  appearance: Appearance;
  speed: number;
  alpha: number;
  codes: KeyCode[];
};
const supported = new Set<string>(
  Object.values(KeyCode).filter((k) =>
    /^(Key[A-Z]|Digit\d|Numpad\w+|Space|Enter|ShiftLeft|ShiftRight|Arrow\w+|Minus|Equal|BracketLeft|BracketRight|Backslash|Semicolon|Quote|Comma|Period|Slash|Backquote|Intl\w+|F1[3-9]|F2[0-4])$/.test(
      k,
    ),
  ),
);
const aliases: Record<string, string> = {
  Space: "SPACE",
  ShiftLeft: "L⇧",
  ShiftRight: "R⇧",
  Enter: "↵",
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Minus: "−",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Backquote: "`",
  NumpadEnter: "N↵",
  NumpadAdd: "N+",
  NumpadSubtract: "N−",
  NumpadMultiply: "N×",
  NumpadDivide: "N÷",
  NumpadDecimal: "N.",
};
export const keyLabel = (v: string) =>
  aliases[v] ??
  v
    .replace(/^Key|^Digit/, "")
    .replace(/^Numpad/, "N")
    .replace(/^Intl/, "");
export function assigned(c: Controls, i: number) {
  if (!i && c.six) return [];
  const keys = [c.codes[i]];
  if (!i && c.codes[0] === "Space")
    for (const alias of [KeyCode.ShiftLeft, KeyCode.ShiftRight])
      if (!c.codes.includes(alias)) keys.push(alias);
  return keys;
}
export function validControls(
  v: Partial<Controls> | null,
): v is Omit<Controls, keyof LineSettings> & Partial<LineSettings> {
  return !!(
    v &&
    validLine(v) &&
    typeof v.mirror === "boolean" &&
    v.appearance &&
    validAppearance(v.appearance) &&
    typeof v.six === "boolean" &&
    Number.isInteger(v.speed) &&
    v.speed! >= 50 &&
    v.speed! <= 300 &&
    Number.isInteger(v.alpha) &&
    v.alpha! >= 0 &&
    v.alpha! <= 100 &&
    Array.isArray(v.codes) &&
    v.codes.length === 7 &&
    new Set(v.codes).size === 7 &&
    v.codes.every((k: unknown) => typeof k === "string" && supported.has(k))
  );
}
export function controls(): Controls {
  try {
    const v = {
      mirror: false,
      appearance: { ...defaultAppearance },
      ...JSON.parse(localStorage.getItem(key) ?? "null"),
    };
    if (validControls(v)) return { ...defaultLine, ...v };
  } catch {}
  return {
    ...defaultLine,
    six: false,
    mirror: false,
    appearance: { ...defaultAppearance },
    speed: 100,
    alpha: 0,
    codes: [...defaults],
  };
}
export function setupControls(
  c: Controls,
  apply: (modeChanged: boolean) => void,
) {
  const dialog = $<HTMLDialogElement>("dialog"),
    speed = field("speed"),
    alpha = field("alpha"),
    gap = field("lineGap"),
    weight = $<HTMLSelectElement>("lineWeight"),
    mirror = field("mirror"),
    six = field("sixPref");
  const keys = defaults.map((_, i) => {
    const b = document.createElement("button");
    b.onclick = () => {
      waiting = i === waiting ? -1 : i;
      refresh();
    };
    $("bindings").append(b);
    return b;
  });
  let waiting = -1;
  function refresh() {
    speed.value = String(c.speed);
    alpha.value = String(c.alpha);
    gap.value = String(c.lineGap);
    weight.value = String(c.lineWeight);
    const fraction = c.lineGap / laneHeight;
    const text =
      c.lineGap === 6 ? "ボタン直上" : (100 * fraction).toFixed(1) + "%";
    set("gapValue", text);
    gap.setAttribute("aria-valuetext", text);
    const preview = $("linePreview");
    preview.style.setProperty("--gap", 100 * fraction + "%");
    preview.style.setProperty("--weight", c.lineWeight / 2 + "px");
    preview.style.setProperty("--column", 100 / (c.six ? 6 : 8) + "%");
    $("keycaps").style.setProperty("--gap-ratio", String(fraction));
    set("speedValue", (c.speed / 100).toFixed(2) + "×");
    set("alphaValue", c.alpha + "%");
    mirror.checked = c.mirror;
    $("flash").style.setProperty("--gap", 100 * fraction + "%");
    six.checked = c.six;
    selected($("six"), c.six);
    selected($("sixTracks"), c.six);
    set("sixTracks", c.six ? "6鍵のみ　ON" : "6鍵のみ　OFF");
    keys.forEach((b, i) => {
      b.textContent = i === waiting ? "…" : keyLabel(c.codes[i]);
      b.title = (i ? "レーン " + i : "Aurora") + "　" + c.codes[i];
      b.setAttribute("aria-label", b.title);
      b.disabled = !i && c.six;
      selected(b, i === waiting);
    });
    set(
      "bindHint",
      waiting >= 0
        ? "割り当てるキーを押してください。重複時は交換、Esc で取消。"
        : (c.six
            ? "左から中央6鍵を変更できます。"
            : "左端は Aurora、続く6個は中央の鍵です。") +
            " ボタンを選び、使いたいキーを押します。" +
            (!c.six && c.codes[0] === "Space"
              ? "未割り当ての Shift も使えます。"
              : ""),
    );
  }
  function commit(mode = false) {
    waiting = -1;
    refresh();
    try {
      localStorage.setItem(key, JSON.stringify(c));
    } catch {
      set("prefStatus", "設定はこのタブ内のみ有効です。");
    }
    apply(mode);
  }
  function toggle() {
    c.six = !c.six;
    commit(true);
  }
  setupAppearance(c.appearance, commit);
  mirror.onchange = () => {
    c.mirror = mirror.checked;
    commit(true);
  };
  six.onchange = toggle;
  button("six").onclick = toggle;
  speed.oninput = () => {
    c.speed = +speed.value;
    commit();
  };
  alpha.oninput = () => {
    c.alpha = +alpha.value;
    commit();
  };
  gap.oninput = () => {
    c.lineGap = +gap.value;
    commit();
  };
  weight.onchange = () => {
    c.lineWeight = +weight.value;
    commit();
  };
  button("lineEdge").onclick = () => {
    c.lineGap = 6;
    commit();
  };
  button("lineReset").onclick = () => {
    Object.assign(c, defaultLine);
    commit();
  };
  button("resetKeys").onclick = () => {
    c.codes = [...defaults];
    commit();
  };
  dialog.addEventListener(
    "keydown",
    (e) => {
      if (waiting < 0) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat) return;
      if (e.code === "Escape") {
        waiting = -1;
        refresh();
        return;
      }
      if (!supported.has(e.code) || e.metaKey || e.ctrlKey || e.altKey) {
        set(
          "bindHint",
          "このキーは使えません。英数字、記号、矢印やテンキーを押してください。",
        );
        return;
      }
      const code = e.code as KeyCode,
        index = c.codes.indexOf(code);
      if (index >= 0) c.codes[index] = c.codes[waiting];
      c.codes[waiting] = code;
      commit();
    },
    true,
  );
  dialog.addEventListener("close", () => {
    waiting = -1;
    refresh();
  });
  dialog.addEventListener("pointerdown", (e) => {
    if (waiting >= 0 && !$("bindings").contains(e.target as Node)) {
      waiting = -1;
      refresh();
    }
  });
  refresh();
  return { toggle };
}
