// The engine for browsers that refuse WebGL. The same solid blocks as BLOCK_VERT in relief.js, but the processor
// works out every corner, light and overlap itself and paints the sides on a plain 2D canvas.
import { camera, cover, EDGE, SCENES, smooth, TAN } from "./relief";
import { matrix } from "./reliefLite";

const fract = (v) => v - Math.floor(v);
const mirror = (u) => Math.abs(1 - Math.abs(1 - u));
const unit = (v) => v.map((x) => x / Math.hypot(...v));
const SUN = unit([0.45, 0.7, 0.75]);
// The sides of a block: which way each faces, and its corners as [right, up, front] signs, going round.
const SIDES = [
  [[0, 0, 1], [[-1, 1, 1], [1, 1, 1], [1, -1, 1], [-1, -1, 1]]],
  [[0, 0, -1], [[1, 1, -1], [-1, 1, -1], [-1, -1, -1], [1, -1, -1]]],
  [[1, 0, 0], [[1, 1, 1], [1, 1, -1], [1, -1, -1], [1, -1, 1]]],
  [[-1, 0, 0], [[-1, 1, -1], [-1, 1, 1], [-1, -1, 1], [-1, -1, -1]]],
  [[0, 1, 0], [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]]],
  [[0, -1, 0], [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1]]],
];

export function tiles(nx, ny, deep) {
  return Array.from({ length: nx * ny }, (_, i) => {
    const x = ((i % nx) + 0.5) / nx, y = (Math.floor(i / nx) + 0.5) / ny, u = (x - 0.5) * EDGE + 0.5, v = (y - 0.5) * EDGE + 0.5;
    const h = fract(Math.sin(x * 127.1 + y * 311.7) * 4375.85), k = fract(h * 57.3), l = fract(h * 91.7);
    return { u, v, mu: mirror(u), mv: mirror(v), d: deep(mirror(u), mirror(v)), h, k, l, axis: unit([h - 0.499, k - 0.499, (l - 0.5) * 0.6]) };
  });
}

// Where the middle of a block is, how far it has broken away (0..1), how big it is and how it has turned.
// At rest all blocks lie in one plane at `flat`, so the photo is whole; they take their real depth as they break loose.
export function place({ u, v, d, h, k, l, axis: [ax, ay, az] }, [px, py], far, flat, burst, time) {
  const order = burst > 0 ? (1 - d) * 0.5 + h * 0.5 : d * 0.5 + h * 0.5, b = burst ? smooth(0, 1, Math.abs(burst) * 1.7 - order * 0.7) : 0;
  const z = flat + (1 / (1 / far + (1 - 1 / far) * d) - flat) * smooth(0, 0.5, b), wide = burst > 0 ? 1 + b * b * (0.3 + 1.8 * k) : 1, push = b * z * 0.18;
  const turn = (burst > 0 ? b * (3 + 6 * k) : -b * (4 + 5 * k)) + b * Math.sin(time + h * 20) * 0.3, c = Math.cos(turn), s = Math.sin(turn), e = 1 - c;
  return {
    x: (u * 2 - 1) * px * z * wide + Math.sin(h * 40) * push,
    y: (1 - v * 2) * py * z * wide + (Math.cos(k * 40) + b * 0.6) * push,
    z: -z * (burst > 0 ? 1 - b * b * (0.3 + h) : 1 + b * (0.3 + 1.6 * h)) + Math.sin(l * 40) * push,
    b, size: z * (1 - smooth(0.8, 1, b)),
    turn: ([x, y, q]) => {
      const dot = (ax * x + ay * y + az * q) * e;
      return [x * c + (ay * q - az * y) * s + ax * dot, y * c + (az * x - ax * q) * s + ay * dot, q * c + (ax * y - ay * x) * s + az * dot];
    },
  };
}

export default function engine(canvas, cut) {
  const g = canvas.getContext("2d", { alpha: false });
  if (!g) throw new Error("no canvas here");
  const [nx, ny] = cut === "p" ? [15, 25] : [30, 18], scenes = [];
  const copy = (img, w, h) => {
    const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), q = c.getContext("2d", { willReadFrequently: true });
    q.drawImage(img, 0, 0, w, h);
    return { c, data: q.getImageData(0, 0, w, h).data, w, h };
  };
  const at = ({ data, w, h }, u, v) => 4 * (Math.min(h - 1, Math.floor(v * h)) * w + Math.min(w - 1, Math.floor(u * w)));
  return {
    add(n, img, deep) {
      const less = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight)), depth = copy(deep, deep.naturalWidth, deep.naturalHeight), small = copy(img, 48, 48);
      const all = tiles(nx, ny, (u, v) => depth.data[at(depth, u, v)] / 255);
      for (const tile of all) tile.colour = [...small.data.slice(at(small, tile.mu, tile.mv), at(small, tile.mu, tile.mv) + 3)];
      scenes[n] = { pic: copy(img, Math.round(img.naturalWidth * less), Math.round(img.naturalHeight * less)).c, shape: img.naturalWidth / img.naturalHeight, tiles: all };
    },
    size(w, h) {
      const less = Math.min(1, 1100 / Math.max(w, h)); // the processor paints every dot itself
      Object.assign(canvas, { width: Math.round(w * less), height: Math.round(h * less) });
    },
    draw(list, time, pointer) {
      const { width: W, height: H } = canvas, aspect = W / H;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.fillStyle = "#172112";
      g.fillRect(0, 0, W, H);
      for (const [n, t, burst] of list) {
        const { pic, shape, tiles: all } = scenes[n], tall = cover(aspect, shape), plane = [tall * shape, tall], s = SCENES[n], flat = s.subject;
        const m = matrix(camera(n, t, time, pointer), aspect);
        const see = (x, y, z) => {
          const w = m[3] * x + m[7] * y + m[11] * z + m[15];
          return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * W, (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * H, w];
        };
        // Lays a piece of the photo over a side, given where three of its corners are on the screen.
        const lay = (sx, sy, sw, sh, a, b, d) => {
          g.setTransform((b[0] - a[0]) / sw, (b[1] - a[1]) / sw, (d[0] - a[0]) / sh, (d[1] - a[1]) / sh, a[0], a[1]);
          g.drawImage(pic, sx, sy, sw, sh, 0, 0, sw, sh);
          g.setTransform(1, 0, 0, 1, 0, 0);
        };
        if (!burst) {
          const x = plane[0] * flat, y = plane[1] * flat;
          lay(0, 0, pic.width, pic.height, see(-x, y, -flat), see(x, y, -flat), see(-x, -y, -flat));
          const scan = s.scan ? Math.max(0, 1 - Math.abs(t) * 2.4) : 0;
          if (!scan) continue;
          g.globalAlpha = scan;
          g.strokeStyle = "#fff";
          g.lineWidth = 3;
          g.beginPath();
          for (const [u, v, half] of s.scan[cut]) {
            const [cx, cy, w] = see((u * 2 - 1) * x, (1 - v * 2) * y, -flat), r = ((half * y * H) / (w * TAN)) * (1 + 1.6 * (1 - scan) + 0.06 * Math.sin(time * 5));
            for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { // corners only, like a camera finder
              g.moveTo(cx + i * r, cy + j * r * 0.55);
              g.lineTo(cx + i * r, cy + j * r);
              g.lineTo(cx + i * r * 0.55, cy + j * r);
            }
          }
          g.stroke();
          const line = (fract(time * 0.3) * 1.5 - 0.25) * H, glow = g.createLinearGradient(0, line - H * 0.16, 0, line);
          glow.addColorStop(0, "rgb(255 199 77 / 0)");
          glow.addColorStop(1, "rgb(255 199 77 / 0.55)");
          g.fillStyle = glow;
          g.fillRect(0, line - H * 0.16, W, H * 0.16);
          g.globalAlpha = 1;
          continue;
        }
        const sw = pic.width * (EDGE / nx), sh = pic.height * (EDGE / ny), seen = [];
        for (const tile of all) {
          const p = place(tile, plane, s.far, flat, burst, time), w = see(p.x, p.y, p.z)[2];
          if (w > 0.15 && p.size > 0) seen.push([w, tile, p]);
        }
        seen.sort((a, b) => b[0] - a[0]); // far ones first
        for (const [, tile, p] of seen) {
          const loose = smooth(0, 0.12, p.b), grow = 1.05 - 0.05 * loose, high = (EDGE / ny) * tall * p.size * grow, wide = (EDGE / nx) * plane[0] * p.size * grow;
          const spot = ([i, j, k]) => {
            const [x, y, z] = p.turn([i * wide, j * high, (k - 1) * high * loose]);
            return see(p.x + x, p.y + y, p.z + z);
          };
          for (const [face, corners] of loose ? SIDES : SIDES.slice(0, 1)) {
            const q = corners.map(spot), [a, b, c, d] = q;
            if (q.some((v) => v[2] < 0.1) || (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) <= 0) continue; // behind the reader, or facing away
            if (q.every((v) => v[0] < 0) || q.every((v) => v[0] > W) || q.every((v) => v[1] < 0) || q.every((v) => v[1] > H)) continue;
            const light = 1 + (0.3 + 1.05 * Math.max(0, p.turn(face).reduce((sum, v, i) => sum + v * SUN[i], 0)) - 1) * loose, front = face[2] > 0;
            if (front) lay(Math.max(0, Math.min(pic.width - sw, tile.mu * pic.width - sw / 2)), Math.max(0, Math.min(pic.height - sh, tile.mv * pic.height - sh / 2)), sw, sh, a, b, d);
            if (front && Math.abs(light - 1) < 0.03) continue;
            g.fillStyle = front ? (light < 1 ? `rgb(0 0 0 / ${1 - light})` : `rgb(255 255 255 / ${(light - 1) * 0.6})`) : `rgb(${tile.colour.map((v) => Math.min(255, v * light * 0.9)).join(" ")})`;
            g.beginPath();
            q.forEach((v, i) => (i ? g.lineTo(v[0], v[1]) : g.moveTo(v[0], v[1])));
            g.fill();
          }
        }
      }
    },
    end() {},
  };
}
