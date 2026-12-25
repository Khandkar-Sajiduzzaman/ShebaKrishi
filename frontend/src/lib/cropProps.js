// The things the harvest meets on its way: a beam scale, slatted crates and a cargo van. About 1 unit = one tomato.
import { BoxGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, RepeatWrapping, SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const TAU = Math.PI * 2, { sin, cos, PI, hypot } = Math;
const Y = new Vector3(0, 1, 0), v = (...a) => new Vector3(...a);
let seed = 3;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function mesh(geometry, material) {
  const m = new Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function grain() {
  const c = new OffscreenCanvas(256, 256), x = c.getContext("2d");
  x.fillStyle = "#c39a68";
  x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const y = rnd() * 256, dark = rnd();
    x.strokeStyle = dark > 0.35 ? `rgba(84,50,22,${0.05 + 0.2 * rnd()})` : `rgba(238,205,158,${0.1 + 0.2 * rnd()})`;
    x.lineWidth = 0.4 + rnd() * 1.8;
    x.beginPath();
    x.moveTo(0, y);
    x.bezierCurveTo(85, y + rnd() * 9 - 4.5, 170, y + rnd() * 9 - 4.5, 256, y);
    x.stroke();
  }
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// A board with the grain along its length, and no two boards alike.
function board(w, h, d, x, y, z, tilt = 0) {
  const g = new BoxGeometry(w, h, d), uv = g.attributes.uv, p = g.attributes.position, long = w >= h && w >= d ? "X" : h >= d ? "Y" : "Z", o = rnd() * 9;
  for (let i = 0; i < uv.count; i++) {
    const across = long === "X" ? p.getY(i) + p.getZ(i) : long === "Y" ? p.getX(i) + p.getZ(i) : p.getX(i) + p.getY(i);
    uv.setXY(i, p[`get${long}`](i) * 0.22 + o, across * 0.45 + o * 1.7);
  }
  return g.rotateZ(tilt).translate(x, y, z);
}

export const wood = () => {
  const map = grain();
  return new MeshStandardMaterial({ map, bumpMap: map, bumpScale: 1.5, roughness: 0.72 });
};

// 4.6 x 1.95 x 2.27, centred. The physics run that filled it used the same box.
export function crateShape() {
  const all = [];
  for (const y of [-0.62, 0.02, 0.66]) {
    for (const z of [-1.06, 1.06]) all.push(board(4.6, 0.5, 0.1, 0, y + (rnd() - 0.5) * 0.03, z, (rnd() - 0.5) * 0.008));
    for (const x of [-2.22, 2.22]) all.push(board(0.1, 0.5, 2.02, x, y + (rnd() - 0.5) * 0.03, 0));
  }
  for (const x of [-2.08, 2.08]) for (const z of [-0.92, 0.92]) all.push(board(0.2, 1.95, 0.2, x, 0, z));
  for (const x of [-2.1, 0, 2.1]) for (const z of [-1.14, 1.14]) all.push(board(0.34, 1.93, 0.07, x, 0, z));
  for (const z of [-0.78, -0.26, 0.26, 0.78]) all.push(board(4.4, 0.08, 0.46, 0, -0.9, z));
  return mergeGeometries(all);
}

const tube = (points, r) => new TubeGeometry(new CatmullRomCurve3(points.map((p) => v(...p)), false, "catmullrom", 0.15), points.length * 6, r, 8);

// The three-wheeled cargo van of every village road, facing -x. The bed is at y 2.02, x -2.5 to 4.7.
export function van(planks) {
  const all = new Group(), paint = new MeshStandardMaterial({ color: 0x0f6b40, roughness: 0.34, metalness: 0.35 });
  const steel = new MeshStandardMaterial({ color: 0xc9ced2, metalness: 1, roughness: 0.26 }), rubber = new MeshStandardMaterial({ color: 0x17181a, roughness: 0.75 });
  const R = 1.12, wheels = [[-4.35, 0], [2.9, -1.28], [2.9, 1.28]].map(([x, z]) => {
    const w = new Group(), spokes = [new TorusGeometry(R - 0.12, 0.035, 8, 48), new CylinderGeometry(0.1, 0.1, 0.36, 14).rotateX(PI / 2)];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU;
      spokes.push(new CylinderGeometry(0.011, 0.011, R - 0.12, 4).translate(0, (R - 0.12) / 2, 0).rotateX(i % 2 ? 0.09 : -0.09).rotateZ(a));
    }
    w.add(mesh(new TorusGeometry(R - 0.055, 0.075, 10, 56), rubber), mesh(mergeGeometries(spokes), steel));
    w.position.set(x, R, z);
    all.add(w);
    return w;
  });
  const bed = [board(7.3, 0.16, 0.12, 1.1, 1.86, -0.92), board(7.3, 0.16, 0.12, 1.1, 1.86, 0.92)];
  for (let i = 0; i < 12; i++) bed.push(board(0.56, 0.1, 2.2, -2.22 + i * 0.603, 1.98, 0));
  all.add(mesh(mergeGeometries(bed), planks));
  all.add(mesh(mergeGeometries([
    tube([[-3.95, 3.02, 0], [-3.7, 2.7, 0], [-3.05, 1.35, 0], [-2.4, 1.05, 0], [2.9, 1.12, 0]], 0.075),
    tube([[-4.05, 3.3, 0], [-3.2, 2.95, 0], [-2.95, 2.6, 0]], 0.06),
    tube([[-2.4, 1.05, 0], [-2.75, 2.2, 0], [-2.95, 3.2, 0]], 0.065),
    tube([[-4.35, R, 0.16], [-4.12, 2.25, 0.16], [-3.98, 2.95, 0.04]], 0.045), tube([[-4.35, R, -0.16], [-4.12, 2.25, -0.16], [-3.98, 2.95, -0.04]], 0.045),
    ...[-0.6, 0.6].flatMap((z) => [tube([[-2.4, 1.05, 0], [-1.6, 1.5, z], [-0.6, 1.8, z]], 0.05), tube([[2.9, 1.12, z], [2.9, 1.8, z]], 0.06)]),
  ]), paint));
  all.add(mesh(mergeGeometries([
    tube([[2.9, 1.12, -1.4], [2.9, 1.12, 1.4]], 0.06), tube([[-3.95, 3, 0], [-4.05, 3.62, 0]], 0.045),
    tube([[-3.35, 3.68, -0.95], [-3.85, 3.78, -0.6], [-4.08, 3.62, 0], [-3.85, 3.78, 0.6], [-3.35, 3.68, 0.95]], 0.042),
    new TorusGeometry(0.34, 0.03, 8, 30).translate(-2.4, 1.05, 0.12), tube([[-2.4, 1.05, 0.2], [-2.05, 0.7, 0.2], [-2.05, 0.7, 0.55]], 0.035), tube([[-2.4, 1.05, -0.2], [-2.75, 1.4, -0.2], [-2.75, 1.4, -0.55]], 0.035),
  ]), steel));
  const soft = [new SphereGeometry(0.34, 20, 14).scale(1.35, 0.4, 0.85).translate(-2.9, 3.28, 0)];
  for (const z of [-1, 1]) soft.push(new CylinderGeometry(0.07, 0.07, 0.42, 12).rotateZ(PI / 2).translate(-3.22, 3.66, z * 0.98));
  all.add(mesh(mergeGeometries(soft), rubber));
  return { all, wheels, R };
}

// The one thing every farmer reads as "a fair price". Pans hang `HANG` below the arm.
export const PIVOT = 5.05, HANG = 3.7;
const ARM = 2.75;
export function balance() {
  const brass = new MeshStandardMaterial({ color: 0xe0a93f, metalness: 1, roughness: 0.27, side: 2 });
  const turned = (points) => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), 40);
  const all = new Group(), arm = new Group(), hangers = [];
  all.add(mesh(turned([[0, 0], [1.05, 0], [1.08, 0.08], [1, 0.2], [0.6, 0.3], [0.32, 0.42], [0.17, 0.7], [0.12, 1.1], [0.11, 2.3], [0.19, 2.42], [0.19, 2.52], [0.11, 2.64], [0.09, 4.7], [0.17, 4.82], [0.13, 5], [0.13, 5.2], [0.2, 5.32], [0.16, 5.5], [0, 5.62]]), brass));
  arm.position.y = PIVOT;
  arm.add(mesh(mergeGeometries([...[-1, 1].map((s) => new CylinderGeometry(0.05, 0.115, ARM, 20).rotateZ((-s * PI) / 2).translate((s * ARM) / 2, 0, 0)), new CylinderGeometry(0.2, 0.2, 0.3, 28).rotateX(PI / 2)]), brass));
  for (const side of [-1, 1]) {
    const parts = [turned([[0, -0.2], [0.62, -0.17], [1.14, -0.02], [1.42, 0.25], [1.44, 0.3], [1.38, 0.28], [1.1, 0.04], [0.6, -0.1], [0, -0.13]])];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + PI / 6, up = HANG - 0.3, chain = new CylinderGeometry(0.018, 0.018, hypot(1.38, up), 6);
      const m = new Mesh(chain);
      m.quaternion.setFromUnitVectors(Y, v(-cos(a) * 1.38, up, -sin(a) * 1.38).normalize());
      m.position.set(cos(a) * 0.69, (HANG + 0.3) / 2, sin(a) * 0.69);
      m.updateMatrix();
      parts.push(chain.applyMatrix4(m.matrix));
    }
    const h = mesh(mergeGeometries(parts), brass);
    h.userData.side = side;
    all.add(h);
    hangers.push(h);
  }
  all.add(arm);
  return { all, arm, pans: hangers, reach: ARM };
}
