import type { Note } from "./rules.ts";
import { pathStep } from "./slides.ts";

export const shapes = ["bar", "frame", "diamond"] as const;
export const palettes = ["chart", "hands", "single"] as const;
export const positions = ["upper", "center", "line"] as const;
export type Appearance = {
  shape: (typeof shapes)[number];
  palette: (typeof palettes)[number];
  left: string;
  right: string;
  size: number;
  timing: (typeof positions)[number];
  reactive: boolean;
};
export const defaultAppearance: Appearance = {
  shape: "bar",
  palette: "chart",
  left: "#62eaff",
  right: "#ff9bd5",
  size: 100,
  timing: "center",
  reactive: true,
};
export function validAppearance(v: Appearance) {
  return (
    !!v &&
    shapes.includes(v.shape) &&
    palettes.includes(v.palette) &&
    positions.includes(v.timing) &&
    [75, 100, 130].includes(v.size) &&
    typeof v.reactive === "boolean" &&
    [v.left, v.right].every(
      (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c),
    )
  );
}
export function headColor(n: Note, a: Appearance) {
  if (n[pathStep]) return "#c9a5ff";
  if (!n.lane || a.palette === "chart") return n.color;
  return a.palette === "hands" && n.lane + (n.width - 1) / 2 > 3.5
    ? a.right
    : a.left;
}
