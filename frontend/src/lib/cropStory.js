// The home story: one harvest of real 3D crops that bursts apart and lands as the next picture on every step.
//   0 the harvest in the air   1 on the scale against the farmer's money   2 laid out and looked at one by one
//   3 streams from many farms into one crate   4 crates on a village cargo van and the money paid out
// Every pose is a function of (scene, time), so scrolling can play it forwards, backwards and stop anywhere.
import {
  ACESFilmicToneMapping, AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, DirectionalLight,
  Fog, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Points,
  PointsMaterial, Quaternion, Scene, ShaderMaterial, ShadowMaterial, SpotLight, Vector2, Vector3, WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import pack from "../assets/story/crops.glb?url";
import { balance, crateShape, HANG, PIVOT, van, wood } from "./cropProps";
import rest from "./cropRest";
import { mix, shapes, smooth, wetSkin } from "./cropShapes";

export const COUNT = 96, SCENES = 5;
const KINDS = ["tomato", "eggplant", "onion", "mango", "lime", "chilli", "potato", "apple"];
const COINS = 48, CRATE = 1.4, TAU = Math.PI * 2;
const { sin, cos, PI, min, max, exp, abs, floor, sqrt } = Math;
const clamp = (x) => min(1, max(0, x));
const ease = (x) => x * x * x * (x * (6 * x - 15) + 10); // slow, fast, slow
const Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);

const rand = (i, n) => {
  const x = sin(i * 127.1 + n * 311.7) * 43758.5453;
  return x - floor(x);
};
const turn = (axis, a) => new Quaternion().setFromAxisAngle(axis, a);

// What each crop does on its own way between two pictures.
const crops = Array.from({ length: COUNT }, (_, i) => {
  const a = i * 2.399963, up = 1 - (2 * (i + 0.5)) / COUNT, flat = sqrt(1 - up * up);
  return {
    out: new Vector3(cos(a) * flat, up * 0.85, sin(a) * flat), // evenly over a ball
    far: 0.35 + 0.65 * rand(i, 1),
    late: rand(i, 2) * 0.3,
    axis: new Vector3(rand(i, 3) - 0.5, rand(i, 4) - 0.5, rand(i, 5) - 0.5).normalize(),
    spin: (rand(i, 6) < 0.5 ? -1 : 1) * (0.6 + rand(i, 7)),
    phase: rand(i, 8) * TAU,
  };
});

// How a crop lies in the neat rows: long ones on their side, stem away from the reader.
const lying = KINDS.map((k) => (k === "tomato" || k === "apple" ? turn(X, -0.35) : turn(X, -PI / 2)));
const lyingY = [0.42, 0.36, 0.42, 0.42, 0.3, 0.12, 0.42, 0.46];

const beam = (t, enter) => 0.32 * (1 - enter) * cos(enter * 9) + 0.035 * sin(t * 0.9);
let tall = false, reach = 2.75; // a phone held upright: closer rows and a shorter arm on the scale (half of it is `reach`)
const pan = (side, tilt, to) => to.set(side * reach * cos(tilt), PIVOT + side * reach * sin(tilt) - HANG, 0);

// The crop that the viewfinder is on, and how far it has moved on to the next one.
const LOOK = { wide: [51, 44, 58, 37, 50, 61, 43, 52], tall: [18, 27, 20, 34, 11, 28, 26, 19] };
const viewfinder = (t) => {
  const n = floor(t / 1.5), k = ease(clamp((t / 1.5 - n) * 2.4));
  const all = tall ? LOOK.tall : LOOK.wide;
  return { from: all[(n + all.length - 1) % all.length], to: all[n % all.length], k };
};
// One kind to a column; on a phone six across, two rows of each kind.
const cell = (i, to) => {
  const kind = i % 8, n = floor(i / 8);
  return tall ? to.set(((n % 6) - 2.5) * 1.3, lyingY[kind], (kind * 2 + (n > 5 ? 1 : 0) - 5) * 1.55) : to.set((kind - 3.5) * 1.36, lyingY[kind], (n - 5.5) * 1.6);
};

const p1 = new Vector3(), q1 = new Quaternion();
const lay = (at, r, k = 1) => {
  at.p.set(r[0], r[1], r[2]).multiplyScalar(k);
  at.q.set(r[3], r[4], r[5], r[6]);
  at.s = k;
};

// Where the two crates stand on the van in the last picture.
const LOAD = 0.5, BED = 2.03, FRONT = new Vector3(-0.72, BED, 0), BACK = new Vector3(2.72, BED, 0);

const scenes = [
  (i, t, at) => {
    const c = crops[i], a = t * 0.07;
    if (i === 0) {
      at.p.set(0.1, 2.95 + 0.1 * sin(t * 0.8), 3.1);
      at.q.copy(turn(X, 0.5 + 0.08 * sin(t * 0.5))).multiply(turn(Y, t * 0.16)).multiply(turn(Z, 0.22));
      at.s = 2;
      return;
    }
    const r = 2.5 + 4.1 * c.far * c.far;
    at.p.set((c.out.x * cos(a) + c.out.z * sin(a)) * r, 3 + c.out.y * r * 1.05 + 0.12 * sin(t * 0.7 + c.phase), (c.out.z * cos(a) - c.out.x * sin(a)) * r * 0.85);
    // Keep clear of the words: on the left of a computer, at the foot of a phone
    if (tall) at.p.y < 2 && (at.p.y = 2 + (at.p.y - 2) * 0.42);
    else if (at.p.x < 0) at.p.x *= 0.5;
    if (at.p.z > 0) at.p.z *= 0.35; // and never in front of the big tomato
    at.q.setFromAxisAngle(c.axis, c.phase + t * 0.14 * c.spin);
    at.s = 0.72 + 0.6 * rand(i, 9);
  },
  (i, t, at, enter) => {
    if (i > 5) return lay(at, rest.heap[i - 6], 0.86), void (at.p.y += 0.02);
    lay(at, rest.pan[i], 0.86);
    at.p.add(pan(-1, beam(t, enter), p1));
  },
  (i, t, at) => {
    const k = i % 8, v = viewfinder(t), lift = i === v.to ? v.k : i === v.from ? 1 - v.k : 0;
    cell(i, at.p);
    at.p.y += lift * 1.1;
    at.q.copy(turn(Y, (rand(i, 10) - 0.5) * 0.3 + lift * 0.9)).multiply(lying[k]);
    if (k === 0) at.q.multiply(turn(Y, rand(i, 11) * TAU));
    at.s = 0.95 + 0.25 * lift;
  },
  (i, t, at) => {
    if (i < 50) return void lay(at, rest.crate[i]);
    const c = crops[i], line = i % 5, s = (t * 0.085 + (floor((i - 50) / 5) + rand(i, 12) * 0.5) / 9.5) % 1;
    const from = [-2.75, -2.1, -PI / 2, -1.04, -0.39][line], r = mix(12, 0.4, s ** 0.9);
    at.p.set(cos(from) * r + sin(s * 9 + line) * 0.25, 1 + 3.4 * s + 3.6 * sin(PI * s ** 1.25) + (rand(i, 13) - 0.5) * 0.5, sin(from) * r * 0.75 + (rand(i, 14) - 0.5) * 0.5);
    at.p.y = mix(at.p.y, 3.4, smooth(0.86, 1, s));
    at.q.setFromAxisAngle(c.axis, c.phase + t * c.spin);
    at.s = smooth(0, 0.08, s) * (1 - smooth(0.95, 1, s));
  },
  (i, t, at) => {
    if (i < 72) {
      lay(at, i < 50 ? rest.crate[i] : rest.crate2[i - 50], LOAD);
      const spilt = abs(at.p.x) > 3.2 * LOAD || abs(at.p.z) > 1.6 * LOAD; // these lie on the road beside the van
      if (spilt) return void (at.p.set(at.p.x * 1.7, at.p.y * 1.25, at.p.z * 1.5 + (at.p.z > 0 ? 1.9 : -1.9)), (at.s = 0.62));
      return void at.p.add(i < 50 ? FRONT : BACK);
    }
    at.p.set(0, 3, -1);
    at.q.identity();
    at.s = 0;
  },
];
const PAID = { x: 0.6, z: 3.5 };
const coinAt = (scene, i, t, at, enter) => {
  at.s = 0;
  at.p.set(0, 2.5, 0);
  at.q.setFromAxisAngle(crops[i].axis, i);
  if (scene === 1 && i < 30) {
    lay(at, rest.panCoins[i]);
    at.p.add(pan(1, beam(t, enter), p1));
  } else if (scene === 4) {
    lay(at, rest.coins[i], 1.15);
    at.p.x += PAID.x;
    at.p.z += PAID.z;
    const s = (t * 0.16 + rand(i, 15)) % 1; // each coin in turn drops in again
    if (s < 0.14) {
      const h = 1 - (s / 0.14) ** 2;
      at.p.y += h * 8;
      at.q.multiply(q1.setFromAxisAngle(crops[i].axis, h * 14));
    }
    at.s *= 1 - smooth(0.97, 1, s);
  }
};

// Camera of every picture: from, at, and how wide. `tall` = a phone held upright.
const views = (tall) =>
  tall
    ? [[0, 3, 17.5, 0, 2.9, 0, 34], [0, 5.4, 24, 0, 2.7, 0, 33], [0, 27, 6, 0, 0, 0.6, 34], [0, 8.8, 25, 0, 2.9, 0, 34], [-22, 10.5, 17.5, 0.1, 1.9, 0.5, 33]]
    : [[0, 3, 13.5, 0, 3, 0, 34], [0, 4.6, 14.4, 0, 2.7, 0, 34], [0, 17, 4.6, 0, 0, 0.5, 34], [0, 7, 16, 0, 2.6, 0, 34], [-5.6, 4.9, 14.4, 0.1, 2.1, 0.5, 34]];

function studio(renderer) {
  const s = new Scene();
  s.background = new Color(0x0b170d);
  const panel = (x, y, z, w, h, power, tint) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(power), side: 2 }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel(-5, 6, 4, 6, 4, 9, 0xfff0d8); // window, up left
  panel(6, 2, -3, 1.5, 7, 9, 0xeafff0); // two strips behind, for bright edges
  panel(-6, 1, -4, 1.2, 6, 6, 0xd4eaff);
  panel(2, 1.5, 8, 6, 3, 1.5, 0xfff0d8);
  panel(0, -6, 0, 10, 10, 0.3, 0x4d6b3a);
  const made = new PMREMGenerator(renderer);
  const { texture } = made.fromScene(s, 0.02);
  made.dispose();
  return texture;
}

const backdrop = () =>
  new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { mid: { value: new Vector2(0.5, 0.5) }, aspect: { value: 1 }, warm: { value: 0 } },
      vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 1., 1.); }",
      fragmentShader: `uniform vec2 mid; uniform float aspect, warm; varying vec2 at;
        void main() {
          vec2 d = (at - mid) * vec2(aspect, 1.);
          float glow = exp(-dot(d, d) * 3.4);
          vec3 c = mix(vec3(.0035, .0125, .0070), mix(vec3(.030, .095, .040), vec3(.105, .078, .020), warm), glow);
          c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 420.; // no bands in the dark
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    })
  );

function taka() {
  const c = new OffscreenCanvas(128, 128), x = c.getContext("2d");
  x.fillStyle = "#777";
  x.fillRect(0, 0, 128, 128);
  x.strokeStyle = x.fillStyle = "#fff";
  x.lineWidth = 7;
  x.beginPath();
  x.arc(64, 64, 55, 0, TAU);
  x.stroke();
  x.font = "bold 76px 'Noto Sans Bengali', 'Hind Siliguri', sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText("৳", 64, 68);
  return new CanvasTexture(c);
}

const load = (url) => new Promise((ok, no) => new GLTFLoader().load(url, ok, undefined, no));

export async function make(canvas) {
  const crops3D = load(pack); // asked for first: it travels while the lights are set up
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  const scene = new Scene(), camera = new PerspectiveCamera(34, 1, 0.5, 60);
  scene.environment = studio(renderer);
  scene.fog = new Fog(0x0a1c10, 15, 34);
  const back = backdrop();
  back.frustumCulled = false;
  back.renderOrder = -2;
  scene.add(back);

  const key = new DirectionalLight(0xfff0d8, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(1024);
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 5;
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 34 });
  key.position.set(-7, 14, 7);
  const spot = new SpotLight(0xfff3d6, 0, 14, 0.3, 0.8);
  scene.add(key, key.target, spot, spot.target);

  const ground = new Mesh(new CircleGeometry(26, 48), new ShadowMaterial({ depthWrite: false }));
  ground.rotation.x = -PI / 2;
  ground.receiveShadow = true;
  ground.renderOrder = -1;
  scene.add(ground);

  const { scene: models } = await crops3D;
  const model = (name) => {
    let found;
    models.traverse((o) => o.isMesh && (o.name === name || o.parent?.name === name) && (found ??= o));
    models.updateMatrixWorld();
    return { geometry: found.geometry.clone().applyMatrix4(found.matrixWorld), material: found.material };
  };
  const wet = wetSkin(), skinOf = (name) => new MeshStandardMaterial({ vertexColors: true, ...(name === "mango" ? { roughness: 0.36 } : { roughness: 0.2, bumpMap: wet, bumpScale: 0.9 }) }); // drops on a pale skin look like warts
  const flocks = KINDS.map((name) => {
    const { geometry, material } = shapes[name] ? { geometry: shapes[name](), material: skinOf(name) } : model(name);
    const m = new InstancedMesh(geometry, material, COUNT / 8);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  });
  const gold = new MeshStandardMaterial({ color: 0xffcf52, metalness: 0.82, roughness: 0.34, bumpMap: taka(), bumpScale: 4 });
  const coins = new InstancedMesh(shapes.coin(), gold, COINS);
  coins.castShadow = coins.receiveShadow = true;
  coins.frustumCulled = false;
  scene.add(coins);

  const scale = balance();
  const planks = wood(), crateGeometry = crateShape(), wagon = van(planks);
  const [crate, crate2] = [0, 1].map(() => {
    const m = new Mesh(crateGeometry, planks);
    m.castShadow = m.receiveShadow = true;
    return m;
  });
  scene.add(scale.all, crate, crate2, wagon.all);

  // Viewfinder: four white corners, like a camera finding a face.
  const finder = new Group(), white = new MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
    for (const [w, h] of [[0.42, 0.055], [0.055, 0.42]]) {
      const m = new Mesh(new BoxGeometry(w, h, 0.02), white);
      m.position.set(x * (0.92 - w / 2 + 0.0275), y * (0.92 - h / 2 + 0.0275), 0);
      finder.add(m);
    }
  scene.add(finder);

  // Dust in the light.
  const dust = new BufferGeometry(), spots = new Float32Array(420);
  for (let i = 0; i < 140; i++) spots.set([(rand(i, 20) - 0.5) * 20, rand(i, 21) * 9 - 1, (rand(i, 22) - 0.4) * 14], i * 3);
  dust.setAttribute("position", new BufferAttribute(spots, 3));
  const dot = new OffscreenCanvas(32, 32), pen = dot.getContext("2d");
  const round = pen.createRadialGradient(16, 16, 0, 16, 16, 16);
  round.addColorStop(0, "#fff");
  round.addColorStop(1, "#fff0");
  pen.fillStyle = round;
  pen.fillRect(0, 0, 32, 32);
  const motes = new Points(dust, new PointsMaterial({ map: new CanvasTexture(dot), color: 0xffe2a0, size: 0.09, transparent: true, opacity: 0.5, depthWrite: false, blending: AdditiveBlending }));
  scene.add(motes);

  const A = { p: new Vector3(), q: new Quaternion(), s: 1 }, B = { p: new Vector3(), q: new Quaternion(), s: 1 };
  const m4 = new Matrix4(), size = new Vector3(), eye = new Vector3(), aim = new Vector3(), tip = new Quaternion();
  let W = 1, H = 1;

  // Heavy things drop in from above and leave the same way. `k` = 0 out of sight, 1 standing.
  const stand = (o, k, x, y, z, s, a = 0) => {
    o.visible = k > 0.001;
    o.position.set(x, y + 13 * (1 - k), z);
    o.rotation.set(0, a + (1 - k) * 0.7, (1 - k) * 0.12);
    o.scale.setScalar(s);
  };

  // p = 0 to 4, t = seconds, mouse = -1 to 1, burst = 0 to 1: the opening, everything flying out from the middle
  function draw(p, t, mouse, burst = 0) {
    const from = min(SCENES - 1, floor(p)), to = min(SCENES - 1, from + 1), u = p - from;
    const near = (n) => (from === n ? 1 - u : to === n && from !== to ? u : 0); // how much of picture n is here
    const there = (n) => ease(clamp(near(n) * 1.7 - 0.7)); // lands in the last part of the change
    const enter1 = from === 1 ? 1 : there(1);

    for (let i = 0; i < COUNT + COINS; i++) {
      const coin = i >= COUNT, n = coin ? i - COUNT : i, c = crops[n];
      const pose = coin ? coinAt : (s, ...rest) => scenes[s](...rest);
      pose(from, n, t, A, enter1);
      if (u > 0) {
        const e = ease(clamp((u - c.late) / 0.7)), open = sin(PI * e);
        pose(to, n, t, B, enter1);
        A.p.lerp(B.p, e);
        // the burst: out from the middle, a few of them right past the reader
        const far = (2.2 + 4.2 * c.far) * open, by = n % 9 === 4 ? 1.5 : 0.75;
        A.p.x += c.out.x * far * 1.15;
        A.p.y += abs(c.out.y) * far * 0.6 + open * 1.1;
        A.p.z += c.out.z * far * by;
        A.q.slerp(B.q, e).premultiply(tip.setFromAxisAngle(c.axis, c.spin * TAU * e + c.spin * open));
        A.s = coin ? max(mix(A.s, B.s, e), open * 0.55 * (from === 1 || to === 1 || to === 4 ? 1 : 0)) : mix(A.s, B.s, e);
      }
      if (burst && !coin) {
        const far = (2 + 4.5 * c.far) * burst;
        A.p.x += c.out.x * far;
        A.p.y += c.out.y * far * 0.8;
        A.p.z += abs(c.out.z) * far * (n % 9 === 4 ? 1.4 : 0.6);
        A.q.premultiply(tip.setFromAxisAngle(c.axis, burst * 2.5));
      }
      m4.compose(A.p, A.q, size.setScalar(max(1e-4, A.s)));
      coin ? coins.setMatrixAt(n, m4) : flocks[n % 8].setMatrixAt(floor(n / 8), m4);
    }
    for (const f of flocks) f.instanceMatrix.needsUpdate = true;
    coins.instanceMatrix.needsUpdate = true;

    stand(scale.all, there(1), 0, 0, 0, 1);
    const tilt = beam(t, enter1);
    scale.arm.rotation.z = tilt;
    scale.arm.scale.x = reach / scale.reach;
    scale.pans.forEach((o, k) => pan(k ? 1 : -1, tilt, o.position));
    const move = from >= 3 ? ease(clamp((p - 3.15) / 0.7)) : 0, tallness = 0.975 * CRATE;
    stand(crate, from >= 3 ? 1 : there(3), FRONT.x * move, mix(tallness, BED + tallness * LOAD, move) + sin(PI * move) * 1.8, 0, CRATE * mix(1, LOAD, move));
    // the van rolls in from the right with the second crate on it
    const arrive = 17 * (1 - ease(clamp(near(4) * 1.25)));
    wagon.all.visible = crate2.visible = near(4) > 0;
    wagon.all.position.x = arrive;
    for (const w of wagon.wheels) w.rotation.z = arrive / -wagon.R;
    crate2.position.set(BACK.x + arrive, BED + tallness * LOAD, 0);
    crate2.scale.setScalar(CRATE * LOAD);
    ground.material.opacity = 0.6 * (1 - near(0));

    // viewfinder and its lamp
    const seen = ease(clamp(near(2) * 3 - 2)), v = viewfinder(t);
    cell(v.from, aim).lerp(cell(v.to, p1), v.k);
    finder.visible = seen > 0;
    spot.intensity = seen * 260;
    spot.position.set(aim.x - 1, 8, aim.z + 2);
    spot.target.position.copy(aim);

    const [a, b] = [views(tall)[from], views(tall)[to]], e = ease(clamp((u - 0.08) / 0.84)), dash = sin(PI * e);
    const at = (k) => mix(a[k], b[k], e);
    eye.set(at(0) + mouse.x * 0.7 + sin(t * 0.23) * 0.18, at(1) - mouse.y * 0.4 + sin(t * 0.31) * 0.1 + dash * 0.6, at(2) - dash * 1.6);
    camera.position.copy(eye);
    camera.lookAt(p1.set(at(3), at(4), at(5)));
    camera.fov = at(6) + dash * 7;
    scene.fog.near = eye.length() + 1;
    scene.fog.far = eye.length() + 17;
    camera.updateProjectionMatrix();
    if (finder.visible) {
      finder.position.copy(aim).setY(aim.y + 1.5);
      finder.quaternion.copy(camera.quaternion);
      finder.scale.setScalar((1 + 0.35 * sin(PI * v.k)) * (1.6 - 0.6 * seen));
    }
    motes.rotation.y = t * 0.012;
    back.material.uniforms.warm.value = 0.55 * near(1) + 0.75 * near(4) + 0.2 * near(3);
    renderer.render(scene, camera);
  }

  // The words are on the left of a computer and at the foot of a phone: the picture sits in what is left.
  function fit(w, h, ratio) {
    (W = w), (H = h), (tall = w < h), (reach = tall ? 1.95 : 2.75);
    renderer.setPixelRatio(ratio);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const x = tall ? 0 : 0.2, y = tall ? 0.2 : 0;
    camera.setViewOffset(W, H, -W * x, H * y, W, H);
    back.material.uniforms.mid.value.set(0.5 + x, 0.5 + y);
    back.material.uniforms.aspect.value = W / H;
  }

  return {
    draw, fit,
    ready: () => renderer.compileAsync(scene, camera),
    dispose() {
      scene.traverse((o) => (o.geometry?.dispose(), o.material?.dispose?.(), o.isInstancedMesh && o.dispose()));
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
