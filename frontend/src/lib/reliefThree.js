// The engine for computers and most phones: three.js, with a finer surface, lens blur, dust in the sunlight and the order lines over the market.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, Group, InterleavedBuffer, InterleavedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, PerspectiveCamera, Points, Scene,
  ShaderMaterial, Texture, TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import { BLOCK_FRAG, BLOCK_VERT, blocks, camera as path, cover, EDGE, FRAG, grid, SCENES, TAN, VERT } from "./relief";

const MARKET = 3;
// Where each order line starts, as [x, y, distance] in the view, and the one buyer they all reach.
const STALLS = [[-0.75, -0.3, 2.2], [-0.35, -0.05, 4], [0.05, 0.02, 5.4], [0.92, -0.05, 2.4], [0.7, -0.4, 1.9], [0.3, -0.5, 1.7]], BUYER = [0.42, 0.42, 3];

function lines(tallPhoto) {
  const group = new Group(), aspect = tallPhoto ? 0.5 : 1.6, put = ([x, y, z]) => new Vector3(x * TAN * aspect * z, y * TAN * z, -z);
  STALLS.forEach((from, i) => {
    const a = put(from), b = put(BUYER), top = a.clone().lerp(b, 0.5).add(new Vector3(0, 0.28, 0));
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { time: { value: 0 }, show: { value: 0 }, from: { value: i * 0.37 } },
      vertexShader: "varying float x; void main(){ x = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: "varying float x; uniform float time, show, from; void main(){ float head = fract(time * .35 + from), tail = head - x; float glow = step(0., tail) * exp(-tail * 9.); gl_FragColor = vec4(vec3(1., .8, .36), (.32 + glow) * step(x, show * 1.02)); }",
    });
    group.add(new Mesh(new TubeGeometry(new CatmullRomCurve3([a, top, b]), 48, 0.0045 * Math.sqrt(from[2]), 6), material));
  });
  return group;
}

function dust(count = 420) {
  const at = new Float32Array(count * 3), kind = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const z = 0.7 + Math.random() ** 1.5 * 4;
    at.set([(Math.random() * 2 - 1) * z * 0.9, (Math.random() * 2 - 1) * z * 0.5, -z], i * 3);
    kind[i] = Math.random();
  }
  const g = new BufferGeometry().setAttribute("position", new BufferAttribute(at, 3)).setAttribute("kind", new BufferAttribute(kind, 1));
  const p = new Points(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { time: { value: 0 }, tall: { value: 1 } },
    vertexShader: "attribute float kind; uniform float time, tall; varying float a; void main(){ vec3 q = position + vec3(sin(time * .2 + kind * 40.), sin(time * .27 + kind * 90.) * .6, 0.) * .12; vec4 m = modelViewMatrix * vec4(q, 1.); a = (.25 + .75 * kind) * (.5 + .5 * sin(time * (.4 + kind) + kind * 60.)); gl_Position = projectionMatrix * m; gl_PointSize = tall * (.0035 + .006 * kind * kind) / -m.z; }",
    fragmentShader: "varying float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(1., .9, .68, a * .38 * smoothstep(1., 0., r)); }",
  }));
  p.frustumCulled = false;
  return p;
}

export default function engine(canvas, cut) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.autoClear = false;
  renderer.setClearColor(0x17210f);
  const scene = new Scene(), eye = new PerspectiveCamera((Math.atan(TAN) * 360) / Math.PI, 1, 0.1, 20), both = new Matrix4();
  const { at, index } = cut === "p" ? grid(200, 320) : grid(480, 300), [BX, BY] = cut === "p" ? [24, 40] : [44, 27], wall = blocks(BX, BY), corners = new InterleavedBuffer(wall.at, 8);
  const surface = new BufferGeometry().setAttribute("at", new BufferAttribute(at, 2)).setIndex(new BufferAttribute(index, 1));
  const rubble = new BufferGeometry().setIndex(new BufferAttribute(wall.index, 1));
  [["mid", 2, 0], ["corner", 3, 2], ["side", 3, 5]].forEach(([name, size, from]) => rubble.setAttribute(name, new InterleavedBufferAttribute(corners, size, from)));
  const orders = lines(cut === "p"), motes = dust(), meshes = [], pieces = [];
  scene.add(orders, motes);
  const texture = (image, sharp) => {
    const t = new Texture(image);
    Object.assign(t, { flipY: false, needsUpdate: true, generateMipmaps: sharp, minFilter: sharp ? LinearMipmapLinearFilter : LinearFilter, anisotropy: sharp ? 8 : 1 });
    return t;
  };
  return {
    add(n, pic, deep) {
      const s = SCENES[n], value = (v) => ({ value: v });
      const material = new ShaderMaterial({
        vertexShader: VERT, fragmentShader: FRAG,
        uniforms: {
          pic: value(texture(pic, true)), deep: value(texture(deep)), view: value(both), plane: value(new Vector2()), far: value(s.far), burst: value(0), rush: value(0), cell: value(new Vector2(EDGE / BX, EDGE / BY)), time: value(0), wind: value(s.wind ?? 0),
          lens: value(2.6), focus: value((1 / s.subject - 1 / s.far) / (1 - 1 / s.far)), scan: value(0), shape: value(pic.naturalWidth / pic.naturalHeight), mark: value((s.scan?.[cut] ?? [[], [], []]).map((m) => new Vector3(...m))),
        },
      });
      meshes[n] = new Mesh(surface, material);
      pieces[n] = new Mesh(rubble, new ShaderMaterial({ vertexShader: BLOCK_VERT, fragmentShader: BLOCK_FRAG, uniforms: material.uniforms, side: DoubleSide }));
      for (const o of [meshes[n], pieces[n]]) scene.add(Object.assign(o, { frustumCulled: false, renderOrder: -1 }));
      renderer.initTexture(material.uniforms.pic.value); // now, not in the middle of a scroll
    },
    size(w, h) {
      renderer.setSize(w, h, false);
      eye.aspect = w / h;
      eye.updateProjectionMatrix();
      motes.material.uniforms.tall.value = h / TAN / 2;
    },
    draw(list, time, pointer, rush) {
      renderer.clear();
      for (const [n, t, burst] of list) {
        const { eye: from, look, roll } = path(n, t, time, pointer), u = meshes[n].material.uniforms, tall = cover(eye.aspect, u.shape.value);
        eye.position.set(...from);
        eye.lookAt(...look);
        eye.rotateZ(roll);
        eye.updateMatrixWorld();
        both.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
        u.plane.value.set(tall * u.shape.value, tall);
        u.burst.value = burst;
        u.rush.value = rush;
        u.time.value = motes.material.uniforms.time.value = time;
        u.scan.value = SCENES[n].scan ? Math.max(0, 1 - Math.abs(t) * 2.4) : 0;
        meshes.forEach((m, i) => (m.visible = i === n && !burst));
        pieces.forEach((m, i) => (m.visible = i === n && !!burst));
        motes.visible = n !== 2 && !burst;
        orders.visible = n === MARKET && !burst;
        for (const l of orders.children) Object.assign(l.material.uniforms.time, { value: time }) && (l.material.uniforms.show.value = Math.max(0, Math.min(1, (t + 0.24) * 5)));
        renderer.clearDepth();
        renderer.render(scene, eye);
      }
    },
    end() {
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.uniforms.pic?.value.dispose();
        o.material?.uniforms.deep?.value.dispose();
        o.material?.dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
