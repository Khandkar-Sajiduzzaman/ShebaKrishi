// The home page story: real photos pushed into 3D by a depth picture (see scripts/make_scenes.py).
// Everything the two drawing engines share: scenes, camera path, shaders and the frame loop.
const files = import.meta.glob("../assets/scenes/*.webp", { eager: true, query: "?url&no-inline", import: "default" });
export const photo = (n, cut) => files[`../assets/scenes/${n}-${cut}.webp`];

export const TAN = 0.36; // half the height of the view at distance 1
// far: how deep the scene goes (the nearest thing is at 1). subject: distance the camera turns around.
// scan: produce the grader's frame locks on to, as [x, y, half size] in the photo.
export const SCENES = [
  { far: 7, subject: 3, wind: 1 },
  { far: 7, subject: 2.6 },
  { far: 2.4, subject: 1.5, scan: { w: [[0.53, 0.285, 0.08], [0.625, 0.51, 0.08], [0.33, 0.35, 0.075]], p: [[0.44, 0.325, 0.065], [0.44, 0.49, 0.065], [0.8, 0.455, 0.065]] } },
  { far: 6, subject: 2.2 },
  { far: 2.8, subject: 1.5 },
];

const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const smooth = (a, b, x) => ((x = clamp((x - a) / (b - a))), x * x * (3 - 2 * x));

// Which scenes show at this point of the story, back to front: [scene, its own time -0.7..0.7, burst].
// burst: 0 = whole photo, up to 1 = blown to pieces past the reader, down to -1 = still far away in pieces.
export function layers(progress, loaded = SCENES.length) {
  const p = clamp(progress, 0, loaded - 1), n = Math.min(Math.floor(p), loaded - 1), f = p - n;
  const out = clamp((f - 0.26) / 0.46), wait = 1 - clamp((f - 0.28) / 0.46);
  return [...(wait < 1 ? [[n + 1, f - 1, -wait]] : []), ...(out < 1 ? [[n, f, out]] : [])];
}

// Drifts around the subject, then dives into the photo as it breaks; the next one is met at full speed and slows down.
export function camera(n, t, time, [px, py] = [0, 0]) {
  const side = n % 2 ? -1 : 1, close = SCENES[n].subject / 2, rush = smooth(0.12, 0.6, t) - smooth(0.24, 0.62, -t);
  return {
    eye: [(side * t * 0.36 + Math.sin(time * 0.3) * 0.04 + px * 0.13) * close, (Math.sin(time * 0.23) * 0.015 - py * 0.06) * close, -(t + 0.5) * 0.32 - rush * 0.75],
    look: [0, 0, -SCENES[n].subject - 0.6],
    roll: side * (rush * 0.42 + t * 0.05),
  };
}

// Half height of the photo at distance 1, so that it always fills the view.
export const cover = (view, pic) => TAN * Math.max(1, view / pic);

export function grid(nx, ny) {
  const at = new Float32Array((nx + 1) * (ny + 1) * 2), index = new Uint32Array(nx * ny * 6);
  for (let y = 0, i = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) at.set([x / nx, y / ny], 2 * i++);
  for (let y = 0, i = 0; y < ny; y++) for (let x = 0; x < nx; x++, i += 6) {
    const a = y * (nx + 1) + x, b = a + nx + 1;
    index.set([a, b, a + 1, a + 1, b, b + 1], i);
  }
  return { at, index };
}

export const EDGE = 1.3; // the surface goes on past the photo, mirrored, so that no border ever shows
export const VERT = `
attribute vec2 at;
uniform sampler2D deep; uniform mat4 view; uniform vec2 plane; uniform float far;
varying vec2 uv_; varying float d_;
void main(){
  vec2 u = (at - .5) * ${EDGE} + .5;
  uv_ = u;
  d_ = texture2D(deep, abs(1. - abs(1. - u))).r;
  float z = 1. / mix(1. / far, 1., d_);
  gl_Position = view * vec4((u.x * 2. - 1.) * plane.x * z, (1. - u.y * 2.) * plane.y * z, -z, 1.);
}`;
const GRADE = "c = mix(c, c * c * (3. - 2. * c), .22) * vec3(1.03, 1., .95);";
export const FRAG = `
precision highp float;
uniform sampler2D pic; uniform float time, wind, lens, focus, scan, shape, rush; uniform vec3 mark[3];
varying vec2 uv_; varying float d_;
void main(){
  vec2 u = abs(1. - abs(1. - uv_));
  float soft = clamp(abs(d_ - focus) * lens, 0., 2.2);
  if (wind > 0. ) { // only green things move, and near ones more
    vec3 g = texture2D(pic, u, soft).rgb;
    u.x += sin(time * 1.7 + u.x * 26. + u.y * 60.) * sin(time * .6 + u.x * 5.) * .0035 * smoothstep(.03, .14, g.g - max(g.r, g.b)) * (.15 + d_);
  }
  vec2 split = (u - .5) * rush * .035; // colours tear apart towards the edges at speed
  vec3 c = vec3(texture2D(pic, u - split, soft).r, texture2D(pic, u, soft).g, texture2D(pic, u + split, soft).b);
  if (scan > 0.) { // the grader's light runs over the real shape of the produce
    float line = fract(time * .3) * 1.5 - .25 - (d_ - .5) * .22;
    float gap = u.y - line;
    c += vec3(1., .78, .3) * (exp(-gap * gap * 9000.) * .9 + exp(-max(-gap, 0.) * 14.) * step(gap, 0.) * .2) * scan;
    for (int i = 0; i < 3; i++) {
      vec2 q = abs(u - mark[i].xy) * vec2(shape, 1.);
      float r = mark[i].z * (1. + 1.6 * (1. - scan) + .06 * sin(time * 5. + float(i) * 2.)), edge = abs(max(q.x, q.y) - r);
      c = mix(c, vec3(1.), (1. - smoothstep(.0018, .0036, edge)) * step(r * .55, min(q.x, q.y)) * scan);
    }
  }
  ${GRADE}
  gl_FragColor = vec4(c, 1.);
}`;

// The explosion: the photo is really a wall of solid blocks. Each has the photo on its front and running down its sides,
// and in a burst it breaks loose, tumbles about its own axis in the sunlight and flies past the reader.
// Eight numbers a corner: the middle of the block in the photo, the corner in the block, which way that side faces.
const SIDES = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]];
export function blocks(nx, ny) {
  const at = new Float32Array(nx * ny * 6 * 4 * 8), index = new Uint16Array(nx * ny * 36);
  let v = 0, i = 0;
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) for (const side of SIDES) {
    const axis = side.findIndex(Boolean);
    index.set([0, 1, 2, 2, 1, 3].map((k) => v + k), i);
    i += 6;
    for (let k = 0; k < 4; k++) {
      const corner = [0, 0, 0], rest = [0, 1, 2].filter((a) => a !== axis);
      corner[axis] = side[axis] / 2;
      corner[rest[0]] = (k & 1) - 0.5;
      corner[rest[1]] = (k >> 1) - 0.5;
      at.set([(x + 0.5) / nx, (y + 0.5) / ny, ...corner, ...side], 8 * v++);
    }
  }
  return { at, index };
}
export const BLOCK_VERT = `
attribute vec2 mid; attribute vec3 corner, side;
uniform sampler2D deep; uniform mat4 view; uniform vec2 plane, cell; uniform float far, burst, time;
varying vec2 uv_; varying float d_, b_, light_, shine_;
float depth(vec2 u){ return texture2D(deep, abs(1. - abs(1. - u))).r; }
vec3 spot(vec2 u, float d){ float z = 1. / mix(1. / far, 1., d); return vec3((u.x * 2. - 1.) * plane.x * z, (1. - u.y * 2.) * plane.y * z, -z); }
vec3 turned(vec3 v, vec3 a, float c, float s){ return v * c + cross(a, v) * s + a * dot(a, v) * (1. - c); }
void main(){
  vec2 m = (mid - .5) * ${EDGE} + .5, u = m + vec2(corner.x, -corner.y) * cell;
  float d = depth(m), h = fract(sin(dot(mid, vec2(127.1, 311.7))) * 4375.85), k = fract(h * 57.3), l = fract(h * 91.7);
  float order = burst > 0. ? (1. - d) * .5 + h * .5 : d * .5 + h * .5; // near blocks go first and land last
  float b = smoothstep(0., 1., abs(burst) * 1.7 - order * .7), loose = smoothstep(0., .03, b); // short: a block that turns while still stretched to its neighbours looks torn
  vec3 p = spot(m, d), axis = normalize(vec3(h - .5, k - .5, (l - .5) * .6) + .001);
  float z = -p.z, wide = 2. * plane.y * cell.y * z;
  vec3 solid = vec3(corner.x * 2. * plane.x * cell.x * z, corner.y * wide, (corner.z - .5) * wide);
  vec3 body = mix(spot(u, depth(u)) - p, solid, loose) * (1. - smoothstep(.8, 1., b));
  float turn = (burst > 0. ? b * (3. + 6. * k) : -b * (4. + 5. * k)) + b * sin(time + h * 20.) * .3, c = cos(turn), s = sin(turn);
  if (burst > 0.) {
    p.xy *= 1. + b * b * (.3 + 1.8 * k);
    p.z += b * b * z * (.3 + 1. * h);
  } else p.z *= 1. + b * (.3 + 1.6 * h);
  p += vec3(sin(h * 40.), cos(k * 40.) + b * .6, sin(l * 40.)) * b * z * .18;
  vec3 n = turned(side, axis, c, s), sun = normalize(vec3(.45, .7, .75));
  light_ = mix(1., .3 + 1.05 * max(dot(n, sun), 0.), loose);
  shine_ = pow(max(dot(n, normalize(sun + vec3(0., 0., 1.))), 0.), 30.) * loose;
  uv_ = u; d_ = d; b_ = b;
  gl_Position = view * vec4(p + turned(body, axis, c, s), 1.);
}`;
export const BLOCK_FRAG = `
precision highp float;
uniform sampler2D pic; uniform float lens, focus;
varying vec2 uv_; varying float d_, b_, light_, shine_;
void main(){
  vec3 c = texture2D(pic, abs(1. - abs(1. - uv_)), clamp(abs(d_ - focus) * lens, 0., 2.2) * (1. - b_)).rgb;
  ${GRADE}
  gl_FragColor = vec4(c * light_ + shine_ * .35, 1.);
}`;

const load = async (src) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
};

// Runs an engine on a canvas until the returned function is called.
// engine(canvas, cut) gives { add(n, picture, depth), size(w, h), draw(layers, time, pointer, rush), end() }.
export function play(canvas, engine, cut, progress, onReady, onFail) {
  let raf = 0, last = 0, p = progress(), time = 0, loaded = 0, over = false, odd = false, frames = 0, slow = 0, rush = 0, intro = -0.25, ratio = Math.min(devicePixelRatio || 1, cut === "p" ? 1.5 : 2), calm = false;
  const pointer = [0, 0], aim = [0, 0];
  const it = engine(canvas, cut);
  const size = () => it.size(Math.round(canvas.clientWidth * ratio), Math.round(canvas.clientHeight * ratio));
  const tick = (now) => {
    raf = requestAnimationFrame(tick);
    const late = now - last, gap = Math.min(late, 100), goal = progress(), moving = Math.abs(goal - p) > 0.002 || (intro < 1 && !calm);
    last = now;
    // A device that cannot keep up gets fewer dots first, then moves only while the reader scrolls.
    if (moving && late < 1000 && ++frames && late > 40) slow++;
    if (frames > 30) {
      if (slow > 12) {
        if (ratio > 1) { ratio = 1; size(); } else calm = true;
      }
      frames = slow = 0;
    }
    if (!moving && (calm || (odd = !odd))) return;
    p += (goal - p) * (1 - Math.exp(-gap * 0.007));
    rush += (Math.min(1, Math.abs(goal - p) * 2.5) - rush) * 0.2;
    intro = Math.min(1, intro + gap / 1700);
    if (!calm) time += (moving ? gap : gap * 2) / 1000;
    pointer.forEach((v, i) => (pointer[i] += (aim[i] - v) * 0.05));
    const list = layers(p, loaded);
    // The opening: the first photo bursts towards the reader and snaps back together.
    if (p < 0.2 && intro > 0 && intro < 1) list[0][2] = Math.sin(Math.PI * Math.sqrt(intro)) * 0.62;
    it.draw(list, time, pointer, rush);
  };
  const point = (e) => e.pointerType === "mouse" && aim.splice(0, 2, (e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  const watch = new ResizeObserver(size);
  const seen = new IntersectionObserver(([e]) => {
    cancelAnimationFrame(raf);
    if (e.isIntersecting && loaded) raf = requestAnimationFrame(tick);
  });
  (async () => {
    for (let n = 0; n < SCENES.length; n++) {
      // One photo ahead of the reader, so nobody pays for scenes they never scroll to.
      while (!over && progress() < n - 1.5) await new Promise((r) => setTimeout(r, 200));
      if (over) return;
      const [pic, deep] = await Promise.all([load(photo(n, cut)), load(photo(n, `${cut}-d`))]);
      if (over) return;
      it.add(n, pic, deep);
      loaded = n + 1;
      if (n) continue;
      size();
      it.draw(layers(p, 1), 0, pointer, 0);
      onReady();
      watch.observe(canvas);
      seen.observe(canvas);
      addEventListener("pointermove", point, { passive: true });
    }
  })().catch(() => !over && !loaded && onFail());
  const lost = () => onFail();
  canvas.addEventListener("webglcontextlost", lost);
  return () => {
    over = true;
    cancelAnimationFrame(raf);
    canvas.removeEventListener("webglcontextlost", lost);
    removeEventListener("pointermove", point);
    watch.disconnect();
    seen.disconnect();
    it.end();
  };
}
