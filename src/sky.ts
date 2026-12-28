// Cached landscape and a moving curtain of light. Only the notes and the
// judgment line occupy the WebGL playfield. These layers never mask them.
import { mix } from "./light.ts";
import type { BackgroundPoint, Cue } from "./rules.ts";
export type Pulse = { cue: Cue; age: number; grade: number };
export function scheduled(
  points: BackgroundPoint[] | undefined,
  ms: number,
): Pulse[] {
  const result: Pulse[] = [];
  if (!points) return result;
  for (let i = points.length - 1; i >= 0 && result.length < 8; i--) {
    const p = points[i],
      age = ms - p.time;
    if (age > 1600) break;
    if (age >= 0 && p.shape)
      result.push({
        cue: {
          time: p.time,
          color: p.color,
          shape: p.shape,
          strength: p.strength ?? 72,
        },
        age,
        grade: 0,
      });
  }
  return result;
}
function layer(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d")!;
}
function random(i: number) {
  const a = Math.sin(i * 71.327 + 117.3) * 19211.147;
  return a - Math.floor(a);
}
function light(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  col: string,
) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col.slice(0, 7) + "00");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}
const tau = 2 * Math.PI;
export class Sky {
  private ctx: CanvasRenderingContext2D;
  private base = layer(2, 2);
  private ridge = layer(2, 2);
  private w = 0;
  private h = 0;
  private last = -1;
  private glow = 0;
  private curtain = layer(10, 240);
  private canvas: HTMLCanvasElement;
  private embedded: boolean;
  constructor(canvas: HTMLCanvasElement, embedded = false) {
    this.canvas = canvas;
    this.embedded = embedded;
    this.ctx = canvas.getContext("2d")!;
    this.resize();
  }
  resize() {
    const width = this.embedded ? this.canvas.clientWidth : innerWidth,
      height = this.embedded ? this.canvas.clientHeight : innerHeight;
    const q = Math.min(1.45, devicePixelRatio, 1860 / width);
    const w = (this.w = this.canvas.width = Math.round(width * q)),
      h = (this.h = this.canvas.height = Math.round(height * q));
    const c = (this.base = layer(w, h)),
      m = (this.ridge = layer(w, h));
    this.last = -1;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#030a1d");
    g.addColorStop(0.37, "#0c1d40");
    g.addColorStop(0.7, "#1d3452");
    g.addColorStop(1, "#020819");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < w * 0.68; i++) {
      const x = random(9 * i + 1) * w,
        y = random(9 * i + 2) * h * 0.74,
        r = Math.pow(random(9 * i + 3), 6) * 1.6 + 0.45;
      c.globalAlpha = random(9 * i + 5) * 0.68 + 0.14;
      c.fillStyle = "#d8f8ff";
      c.fillRect(x, y, r, r);
      if (r > 1.95) {
        light(c, x, y, 6, "#cbefff88");
        c.fillRect(x - 3, y + 0.6, 8, 0.6);
        c.fillRect(x + 0.6, y - 3, 0.6, 8);
      }
    }
    c.globalAlpha = 1;
    for (let j = 0; j < 4; j++) {
      const ys: number[] = [];
      for (let x = 0; x <= w; x++) {
        const u = x / w;
        let y = 0.71 + j * 0.054 - 0.1 * Math.pow(Math.abs(2 * u - 1), 2);
        for (let o = 0; o < 9; o++) {
          const k = (u + 0.35 * j) * Math.pow(2, o) * 6,
            idx = Math.floor(k);
          const noise = (a: number) => random(a + 37 * o + 911 * j);
          y +=
            ((noise(idx) * (1 - k + idx) + noise(idx + 1) * (k - idx) - 0.5) *
              0.145) /
            Math.pow(1.78, o);
        }
        ys.push(y * h);
      }
      m.beginPath();
      m.moveTo(0, h);
      ys.forEach((y, x) => m.lineTo(x, y));
      m.lineTo(w, h);
      m.closePath();
      const grd = m.createLinearGradient(0, h * 0.5, 0, h);
      grd.addColorStop(0, ["#355378", "#1b3659", "#101f39", "#091327"][j]);
      grd.addColorStop(1, "#04091a");
      m.fillStyle = grd;
      m.fill();
      if (j < 2) {
        m.fillStyle = j ? "#a5d9ff1f" : "#c2efff45";
        for (let x = 1; x < w; x++) {
          const slope = Math.max(0, ys[x] - ys[x - 1]);
          m.fillRect(x, ys[x], 1, slope * random(x + j) * h * 0.016 + 0.6);
        }
      }
    }
    for (let i = 0; i < 80; i++) {
      const x = random(131 + i) * w,
        y = (0.81 + random(i + 17) * 0.045) * h;
      light(m, x, y, 3, "#ffdca078");
    }
    const v = m.createLinearGradient(0, h * 0.6, 0, h);
    v.addColorStop(0, "#03081500");
    v.addColorStop(1, "#020716ef");
    m.fillStyle = v;
    m.fillRect(0, 0, w, h);
  }
  paint(
    t: number,
    color: string,
    pulses: Pulse[],
    calm: boolean,
    force = false,
    power = 0,
  ) {
    const current = performance.now();
    if (!force && this.last >= 0 && current - this.last < (calm ? 70 : 32))
      return;
    // Ease brightness over time so a broken combo never flashes the screen.
    const elapsed = Math.max(0, current - this.last);
    this.glow = calm
      ? 0
      : power + (this.glow - power) * Math.exp(-elapsed / 450);
    this.last = current;
    const { ctx: c, w, h } = this,
      sec = calm ? 1 : t * 0.001;
    c.drawImage(this.base.canvas, 0, 0);
    c.globalCompositeOperation = "lighter";
    light(c, w * 0.18, h * 0.37, h * 0.57, color + (calm ? "24" : "44"));
    light(
      c,
      w * 0.91,
      h * 0.24,
      h * 0.66,
      mix(color, "#7440ff", 0.7) + (calm ? "24" : "4d"),
    );
    const curtain = this.curtain;
    for (let n = 0; n < 2; n++) {
      const col = n ? mix(color, "#a272ff", 0.55) : color;
      const g = curtain.createLinearGradient(0, 0, 0, 240);
      g.addColorStop(0, "#7788ff00");
      g.addColorStop(0.47, mix(col, "#745fff", 0.6) + "24");
      g.addColorStop(0.79, col + "8e");
      g.addColorStop(0.856, col + "dd");
      g.addColorStop(0.881, col + "4b");
      g.addColorStop(1, col + "00");
      curtain.clearRect(0, 0, 10, 240);
      curtain.fillStyle = g;
      curtain.fillRect(0, 0, 10, 240);
      const dim = calm ? 0.33 : 1 + this.glow * 0.65,
        step = w > 900 ? 2 : 1;
      for (let x = 0; x < w; x += step) {
        const u = x / w;
        const d = u * 7 + sec * 0.12 + n * 2.9;
        const y =
          (0.28 +
            n * 0.055 +
            0.105 * Math.sin(d + 0.64 * Math.sin(2.28 * d + sec * 0.17)) +
            0.052 * Math.sin(3 * d + 0.5 * Math.cos(d * 3)) +
            0.02 * Math.cos(5.3 * d + 0.5 * Math.sin(12 * d + sec * 0.36))) *
          h;
        const len =
          h *
          (0.34 +
            this.glow * 0.12 +
            0.115 * Math.cos(d * 2) +
            0.134 * random(x + 112 * n) +
            0.06 * Math.sin(x * 0.085 + sec));
        c.globalAlpha = Math.min(
          1,
          dim *
            (0.46 + 0.22 * Math.sin(d * 1.7) + 0.17 * random(x + 713)) *
            (n ? 0.63 : 1),
        );
        c.drawImage(curtain.canvas, x, y - 0.855 * len, step, len);
      }
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    c.drawImage(this.ridge.canvas, 0, 0);
    if (!calm) for (const pulse of pulses) this.pulse(pulse);
  }
  pulse({ cue, age, grade }: Pulse) {
    if (age < 0 || age > 1600 || grade > 2 || !cue.strength) return;
    const { ctx: c, w, h } = this;
    const p = age / 1600,
      e = 1 - Math.pow(1 - p, 3),
      a = (((1 - p) ** 1.45 * cue.strength) / 100) * [1, 0.82, 0.63][grade];
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = a;
    for (const sign of [-1, 1]) {
      const bx = w * (0.5 + sign * 0.194),
        by = h * 0.74;
      light(c, bx, by, h * 0.33, cue.color + "94");
      c.strokeStyle = cue.color;
      c.lineWidth = 2;
      if (cue.shape === "arch") {
        for (let line = 0; line < 4; line++) {
          c.globalAlpha = a * (1 - line * 0.19);
          c.beginPath();
          c.moveTo(bx, by);
          c.bezierCurveTo(
            bx + sign * w * (0.38 * e),
            by - h * 0.2,
            w * 0.5 + sign * w * (0.34 - 0.3 * e),
            h * (0.49 - 0.5 * e + line * 0.021),
            w * 0.5 + sign * w * 0.19 * (1 - e),
            h * (0.72 - 0.66 * e),
          );
          c.stroke();
        }
      } else if (cue.shape === "bloom") {
        for (let i = 1; i < 4; i++) {
          c.beginPath();
          c.arc(bx, by, (e * h * 0.29 * i) / 3, 0, tau);
          c.globalAlpha = a * (1.2 - i * 0.2);
          c.stroke();
        }
      }
      for (let i = 0; i < 85; i++) {
        const r = random(i * 3),
          v = random(i * 3 + 2);
        let x = bx + sign * w * (0.32 * r - 0.04) * e,
          y = by - h * (0.4 + v * 0.38) * e + h * 0.35 * p * p;
        if (cue.shape === "arch") {
          x =
            bx +
            sign * w * (0.19 * Math.sin(e * Math.PI * 1.4) + 0.07 * (v - 0.5));
          y = by - e * h * (0.4 + 0.29 * r);
        }
        if (cue.shape === "rain") {
          x = bx + sign * (r - 0.04) * w * 0.34;
          y = h * (v * 0.62 - 0.3 + p * 0.86);
        }
        c.globalAlpha = a * (0.4 + 0.6 * v);
        c.fillStyle = i % 3 ? cue.color : "#ffffff";
        c.fillRect(
          x,
          y,
          1.4 + r * 1.8,
          cue.shape === "rain" ? 5 + 26 * r : 1.8 + r * 2,
        );
      }
    }
    c.restore();
  }
}
