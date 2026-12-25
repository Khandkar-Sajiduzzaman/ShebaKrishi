// Crops with no free scanned model, shaped in code: about the size of one tomato (1 unit), centred, y up.
import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const { sin, cos, PI, exp, abs, max, min } = Math;
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => ((x = min(1, max(0, (x - a) / (b - a)))), x * x * (3 - 2 * x));

// `at(v, angle)` gives [x, y, z, colour] from the stem (v = 0) to the tip (v = 1).
function skin(at, rows = 30, cols = 40) {
  const position = [], color = [], uv = [], index = [];
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++) {
      const [x, y, z, tint] = at(r / rows, (c / cols) * 2 * PI);
      position.push(x, y, z);
      color.push(tint.r, tint.g, tint.b);
      uv.push((c / cols) * 2, r / rows);
      if (r < rows && c < cols) {
        const a = r * (cols + 1) + c, b = a + cols + 1;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute("color", new BufferAttribute(new Float32Array(color), 3));
  g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // The seam is two columns of the same points: give them one normal, or it shows as a line.
  const n = g.attributes.normal;
  for (let r = 0; r <= rows; r++) {
    const a = r * (cols + 1), b = a + cols, sum = [n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)], len = Math.hypot(...sum) || 1;
    for (const i of [a, b]) n.setXYZ(i, sum[0] / len, sum[1] / len, sum[2] / len);
  }
  return g;
}

const c = (hex) => new Color(hex);
const blend = (a, b, k) => a.clone().lerp(b, k);
const green = c(0x3f7a26), pale = c(0x9bb45a), dark = c(0x24511a);

// Pointed green leaves round the stem. `lift` = how far they stand off the skin.
function calyx(count, length, width, y, lift, droop) {
  const leaves = [];
  for (let i = 0; i < count; i++) {
    const turn = (i / count) * 2 * PI + sin(i * 7) * 0.18, long = length * (0.85 + 0.3 * abs(sin(i * 5.3)));
    const g = skin((v, a) => {
      const w = width * sin(PI * min(1, 0.12 + v * 0.88)) * (1 - v * 0.35), out = v * long, side = cos(a) * w;
      const up = y + lift * sin(v * PI * 0.8) - droop * v * v + sin(a) * 0.012 + abs(side) * 0.25;
      return [cos(turn) * out - sin(turn) * side, up, sin(turn) * out + cos(turn) * side, blend(green, pale, v * 0.4 + 0.2 * abs(cos(a)))];
    }, 7, 6);
    leaves.push(g);
  }
  return leaves;
}
function stem(length, r, y, lean = 0.12) {
  return skin((v, a) => {
    const w = r * (1 + 0.5 * exp(-v * 7) + 0.25 * smooth(0.8, 1, v)) * (v === 1 ? 0.001 : 1);
    return [cos(a) * w + lean * v * v, y + v * length, -sin(a) * w, blend(green, dark, v)];
  }, 8, 10);
}

export const shapes = {
  tomato() {
    const red = c(0xc3140a), deep = c(0x9c0a06), orange = c(0xe0641a);
    const body = skin((v, a) => {
      const p = v * PI, lobe = 1 + 0.03 * cos(5 * a + 0.4) * sin(p) ** 0.6 * (1.3 - v) + 0.012 * sin(3 * a);
      const r = 0.53 * sin(p) ** 0.86 * lobe;
      const y = 0.43 * cos(p) - 0.15 * exp(-((p / 0.42) ** 2)) + 0.03 * exp(-(((PI - p) / 0.3) ** 2));
      return [r * cos(a), y, r * sin(a), blend(blend(red, deep, 0.5 + 0.5 * sin(a * 2 + v * 3)), orange, 0.75 * exp(-((v / 0.2) ** 2)))];
    }, 32, 48);
    return mergeGeometries([body, ...calyx(6, 0.34, 0.055, 0.3, 0.13, 0.05), stem(0.2, 0.03, 0.27)]);
  },
  eggplant() {
    const purple = c(0x24082f), light = c(0x4a1550);
    const body = skin((v, a) => {
      const r = 0.36 * sin(PI * min(1, v)) ** 0.5 * (0.6 + 0.52 * smooth(0.05, 0.75, v));
      const y = 0.85 - 1.7 * v, bend = 0.16 * (y * y) - 0.05;
      return [r * cos(a) + bend, y, r * sin(a), blend(purple, light, 0.35 * exp(-((v / 0.16) ** 2)) + 0.12 * (0.5 + 0.5 * sin(a)))];
    }, 32, 36);
    const cap = [...calyx(5, 0.3, 0.13, 0.86, 0.06, 0.34), stem(0.32, 0.06, 0.82, 0.1)];
    for (const g of cap) g.translate(0.07, 0, 0);
    return mergeGeometries([body, ...cap]);
  },
  chilli() {
    const body = skin((v, a) => {
      const y = 0.75 - 1.5 * v, r = 0.105 * (1 - v ** 2.6) ** 0.8 * (0.75 + 0.25 * smooth(0, 0.12, v)) * (1 + 0.05 * sin(a * 2 + v * 9)) + (v < 0.001 ? -0.07 : 0);
      return [r * cos(a) + 0.2 * v * v - 0.04 * sin(v * 7), y, r * sin(a) + 0.05 * sin(v * 5), blend(c(0x2f7d14), c(0x6fae27), 0.35 + 0.35 * sin(a + v * 4))];
    }, 28, 16);
    const cap = [skin((v, a) => [0.092 * cos(a) * (0.3 + 0.7 * v), 0.79 - 0.09 * v, 0.092 * sin(a) * (0.3 + 0.7 * v), dark], 4, 14), stem(0.34, 0.022, 0.76, 0.12)];
    return mergeGeometries([body, ...cap]);
  },
  mango() {
    const gold = c(0xe8930c), leaf = c(0x7d9a1f), blush = c(0xc23a10);
    const body = skin((v, a) => {
      const p = v * PI, x = cos(a), r = 0.45 * sin(p) ** 0.94 * (1 + 0.12 * cos(p));
      const y = 0.68 * cos(p) - 0.05 * exp(-((p / 0.25) ** 2)), side = 0.16 * sin(p * 1.1) * v - 0.05;
      const cheek = smooth(0.1, 0.9, 0.5 + 0.5 * cos(a - 0.8)) * smooth(0.75, 0.1, v);
      return [r * x * 1.06 + side, y, r * sin(a) * 0.84, blend(blend(gold, leaf, smooth(0.2, 0.95, 0.5 - 0.5 * cos(a - 0.6)) * 0.55), blush, cheek * 0.75)];
    }, 30, 40);
    return mergeGeometries([body, stem(0.1, 0.03, 0.59, 0.02)]);
  },
  coin() {
    const g = new CylinderGeometry(0.42, 0.42, 0.085, 40);
    return g;
  },
};

// Height of a wet skin: water drops of many sizes over fine pores. Used as a bump map, so light catches every drop.
export function wetSkin(size = 512, drops = 330) {
  const px = new Uint8Array(size * size);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < px.length; i++) px[i] = 40 + rnd() * 3;
  for (let d = 0; d < drops; d++) {
    const r = 1.6 + 11 * rnd() ** 4, x = rnd() * size, y = rnd() * size;
    for (let j = -Math.ceil(r); j <= r; j++)
      for (let i = -Math.ceil(r); i <= r; i++) {
        const q = 1 - (i * i + j * j) / (r * r);
        if (q <= 0) continue;
        const at = ((Math.round(y + j) + size) % size) * size + ((Math.round(x + i) + size) % size);
        px[at] = max(px[at], 40 + 17 * r * Math.sqrt(q));
      }
  }
  const t = new DataTexture(px, size, size, RedFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
export { mix, smooth };
