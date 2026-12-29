import {
  defaultLine,
  lineY,
  scrollSpeed,
  laneHeight,
  type LineSettings,
} from "./judgment-line.ts";
import { headColor, type Appearance } from "./appearance.ts";
import { pathStep } from "./slides.ts";
import type { TimelineMap } from "./timing.ts";
import { Actor, Renderable, Transform, type Scene } from "@simpludify/web";
import type { Result } from "./rules.ts";
import { keys } from "./rules.ts";

const rgb = (color: string) => parseInt(color.slice(1, 7), 16);
function box(
  scene: Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
  z: number,
  opacity = 1,
  rotation = 0,
) {
  const a = new Actor(),
    pos = a.add(new Transform({ x, y })),
    v = a.add(
      new Renderable({
        width: w,
        height: h,
        color,
        opacity,
        zIndex: z,
        rotation,
      }),
    );
  scene.add(a);
  return { pos, v };
}
export function highway(scene: Scene, caps: HTMLElement[]) {
  const initialY = lineY(defaultLine.lineGap);
  const rect = (
    ...args: Parameters<typeof box> extends [Scene, ...infer R] ? R : never
  ) => box(scene, ...args);
  const plate = rect(320, 360, 640, 720, 0x091328, 0);
  const boundaries: ReturnType<typeof rect>[] = [];
  const sides = [40, 600].map((x) => rect(x, 360, 80, 720, 0x45ffe3, 1, 0.12));
  const active = caps.map((_, i) => {
    if (i > 0)
      boundaries.push(
        rect(
          i * 80,
          360,
          i === 4 ? 2 : 1,
          720,
          0x9ab5d9,
          2,
          i === 4 ? 0.48 : 0.24,
        ),
      );
    if ([0, 7].includes(i))
      rect(i === 0 ? 3 : 637, 360, 3, 720, 0x83edff, 2, 0.45);
    return rect(40 + 80 * i, 601, 78, 238, 0x96ffe7, 3, 0);
  });
  const gridItem = () => rect(320, 0, 640, 1, 0xa3cdfd, 2, 0.13);
  const grid = Array.from({ length: 6 }, gridItem);
  const diamonds: ReturnType<typeof rect>[] = [],
    outer: ReturnType<typeof rect>[] = [];
  for (let i = 0; i < 8; i++) {
    const x = 40 + i * 80;
    diamonds.push(rect(x, initialY + 26, 8, 8, 0xc5e1fc, 4, 0.75, Math.PI / 4));
    if (i === 0 || i === 7)
      outer.push(
        rect(x, initialY + 26, 18, 18, 0x84fbe4, 4, 0.24, Math.PI / 4),
      );
  }
  const halo = rect(320, initialY, 640, 32, 0x6bffeb, 4, 0.18);
  const rim = rect(320, initialY, 640, 16, 0x54ffde, 4, 0.62);
  const outline = rect(320, initialY, 640, 10, 0x041429, 4);
  const core = rect(320, initialY, 640, 6, 0xffffff, 4);
  const slot = () => ({
    body: rect(0, 0, 70, 1, 0xffce83, 5, 0.46),
    tail: rect(0, 0, 70, 6, 0xffdf91, 6),
    flare: rect(0, 0, 70, 26, 0xffffff, 6, 0.18),
    main: rect(0, 0, 70, 16, 0xffffff, 7),
    shine: rect(0, 0, 68, 3, 0xffffff, 8, 0.88),
    gem: rect(0, 0, 22, 22, 0xffffff, 9, 1, Math.PI / 4),
    cut: rect(0, 0, 12, 12, 0x111e3a, 10, 1, Math.PI / 4),
  });
  const slots = Array.from({ length: 20 }, slot);
  const lineItem = () => rect(320, 0, 488, 2, 0xaffbe4, 5, 0.4);
  const line = Array.from({ length: 3 }, lineItem);
  const burst = Array.from({ length: 8 }, (_, i) =>
    rect(40 + i * 80, initialY, 18, 18, 0xa9ffec, 10, 0, Math.PI / 4),
  );
  return (
    r: Result,
    t: number,
    tint: string,
    solo: boolean,
    calm: boolean,
    map: TimelineMap,
    controls: LineSettings & {
      six: boolean;
      speed: number;
      alpha: number;
      appearance: Appearance;
    },
  ) => {
    const style = controls.appearance,
      scale = style.size / 100;
    const y0 = lineY(controls.lineGap);
    const markerY = y0 + 26;
    for (const bar of [halo, rim, outline, core]) bar.pos.y = y0;
    core.v.height = controls.lineWeight;
    outline.v.height = controls.lineWeight + 4;
    rim.v.height = controls.lineWeight + 10;
    halo.v.height = controls.lineWeight + 26;
    const six = controls.six,
      speed = scrollSpeed(controls.speed),
      size = 640 / (six ? 6 : 8),
      edge = six ? 1 : 0;
    plate.v.color = controls.alpha ? 0x000000 : 0x091328;
    boundaries.forEach((b, i) => {
      b.pos.x = (i + 1 - edge) * size;
      b.v.visible = !six || (i > 0 && i < 6);
    });
    for (const b of sides) b.v.visible = !six;
    for (const b of outer) {
      b.pos.y = markerY;
      b.v.visible = !six && markerY <= laneHeight - 14;
    }
    sides.forEach((p) => (p.v.color = rgb(tint)));
    caps.forEach((b, i) => {
      const x = (i + 0.5 - edge) * size;
      diamonds[i].pos.y = markerY;
      diamonds[i].v.visible =
        markerY <= laneHeight - 6 && (!six || (i > 0 && i < 7));
      diamonds[i].pos.x = active[i].pos.x = burst[i].pos.x = x;
      active[i].v.width = size - 2;
      const down = [...r.held].some((k) => keys[k] === (i === 7 ? 0 : i));
      b.classList.toggle("down", down);
      active[i].v.opacity = down ? 0.21 : 0;
      burst[i].v.opacity = 0;
    });
    const now = map.distance(t);
    const yAt = (time: number) => y0 - (map.distance(time) - now) * speed;
    let lines = 0;
    for (const beat of map.beats(
      t - (controls.lineGap * 4) / speed,
      t + (y0 * 4) / speed,
    )) {
      const y = yAt(beat);
      if (y > 720) continue;
      if (y < 0) break;
      if (!grid[lines]) grid.push(gridItem());
      const p = grid[lines++];
      p.v.visible = true;
      p.pos.y = y;
    }
    for (let i = lines; i < grid.length; i++) grid[i].v.visible = false;
    let count = 0,
      link = 0;
    for (let j = r.firstVisible; j < r.ns.length; j++) {
      const s = r.ns[j],
        n = s.n;
      if (s.done || s.end < t - 230) continue;
      const head = yAt(n.time);
      if (head < -40) break;
      const y = s.on ? y0 : Math.min(y0 + 58, head);
      const tail = yAt(s.end);
      const aurora = n.lane === 0,
        col = rgb(headColor(n, style));
      if (aurora) {
        if (!line[link]) line.push(lineItem());
        const z = line[link++];
        z.v.visible = true;
        z.pos.y = y;
        z.v.color = col;
        z.v.opacity = solo ? 0.62 : 0.27;
      }
      for (const lane of aurora ? [0, 8 - n.width] : [n.lane]) {
        if (!slots[count]) slots.push(slot());
        const b = slots[count++];
        const x = (lane - edge + n.width / 2) * size,
          w = n.width * size - 10;
        for (const item of Object.values(b)) {
          item.pos.x = x;
          item.pos.y = y;
          item.v.visible = true;
        }
        const step = n[pathStep];
        const plain = !aurora && !step;
        const diamond = plain && style.shape === "diamond" && n.width === 1;
        const frame = plain && style.shape === "frame";
        const height = (aurora ? 20 : 15) * scale;
        b.main.v.width = diamond ? 27 * scale : w;
        b.main.v.height = diamond ? 27 * scale : height;
        b.main.v.rotation = diamond ? Math.PI / 4 : 0;
        b.main.v.color = col;
        b.flare.v.width = diamond ? 34 * scale : w + 6;
        b.flare.v.height = (diamond ? 34 : 26) * scale;
        b.flare.v.rotation = b.main.v.rotation;
        b.flare.v.color = col;
        b.shine.v.width = diamond ? 11 * scale : w - 6;
        b.shine.v.height = diamond
          ? 11 * scale
          : frame
            ? Math.max(3, height - 7)
            : 3;
        b.shine.v.rotation = b.main.v.rotation;
        b.shine.v.color = frame ? 0x091328 : 0xffffff;
        b.shine.pos.y = frame || diamond ? y : y - height / 2 + 2;
        b.gem.v.visible = b.cut.v.visible = aurora;
        b.body.v.visible = b.tail.v.visible = n.type === "Long";
        b.body.v.rotation = 0;
        b.gem.v.color = 0xffffff;
        if (step) {
          b.gem.v.visible = true;
          b.gem.v.color = 0xf4deff;
          if (step.next !== undefined) {
            const dy = yAt(step.next) - y,
              dx = size * step.direction;
            b.body.v.visible = true;
            b.body.v.color = 0xcf9eff;
            b.body.pos.x = x + dx / 2;
            b.body.pos.y = y + dy / 2;
            b.body.v.width = 16;
            b.body.v.height = Math.hypot(dx, dy);
            b.body.v.rotation = Math.atan2(-dx, dy);
          }
        }
        if (n.type === "Long") {
          b.body.v.color = 0xffce83;
          b.body.v.width = w - 9;
          b.body.pos.y = (tail + y) / 2;
          b.body.v.height = Math.max(1, y - tail);
          b.tail.pos.y = tail;
          b.tail.v.width = w;
        }
      }
    }
    for (let i = link; i < line.length; i++) line[i].v.visible = false;
    for (let i = count; i < slots.length; i++)
      for (const v of Object.values(slots[i])) v.v.visible = false;
    for (const hit of r.hits.slice(-5)) {
      const d = t - hit.at;
      if (hit.g >= 3 || d < 0 || d > 260) continue;
      const n = r.ns[hit.id].n;
      for (const lane of n.lane === 0 ? [0, 7] : [n.lane]) {
        const item = burst[lane];
        item.v.color = rgb(headColor(n, style));
        item.pos.y = y0 - (calm ? 0 : d * 0.22);
        item.v.opacity = (1 - d / 260) * 0.95;
        item.v.width = item.v.height = calm ? 14 : 13 + d * 0.115;
      }
    }
  };
}
