// The phone engine: plain WebGL, no library, under 2 kB.
import { BLOCK_FRAG, BLOCK_VERT, blocks, camera, cover, EDGE, FRAG, grid, SCENES, TAN, VERT } from "./relief";

// Projection times view, column by column.
export function matrix({ eye, look, roll }, aspect) {
  const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), unit = (a) => a.map((v) => v / Math.hypot(...a));
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const z = unit(sub(eye, look)), flat = unit(cross([0, 1, 0], z)), up = cross(z, flat), c = Math.cos(roll), s = Math.sin(roll);
  const x = flat.map((v, i) => v * c + up[i] * s), y = up.map((v, i) => v * c - flat[i] * s), near = 0.1, far = 20;
  const a = (far + near) / (near - far), b = (2 * far * near) / (near - far);
  const rows = [[...x, -dot(x, eye)].map((v) => v / (TAN * aspect)), [...y, -dot(y, eye)].map((v) => v / TAN), [...z, -dot(z, eye)].map((v, i) => v * a + (i === 3 ? b : 0)), [...z, -dot(z, eye)].map((v) => -v)];
  return [0, 1, 2, 3].flatMap((i) => rows.map((r) => r[i]));
}

export default function engine(canvas, cut) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl?.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) throw new Error("no 3D here");
  // A program with its own points: parts = [[name, how many numbers]...]
  const model = (vert, frag, { at, index }, parts) => {
    const prog = gl.createProgram(), points = gl.createBuffer(), order = gl.createBuffer(), slots = {}, step = parts.reduce((n, [, size]) => n + size, 0) * 4;
    for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(prog, sh);
    }
    parts.forEach(([name], i) => gl.bindAttribLocation(prog, i, name));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("no 3D here");
    gl.bindBuffer(gl.ARRAY_BUFFER, points);
    gl.bufferData(gl.ARRAY_BUFFER, at, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    return {
      slot: (name) => (slots[name] ??= gl.getUniformLocation(prog, name)),
      use() {
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, points);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
        for (let i = 0; i < 3; i++) gl[parts[i] ? "enableVertexAttribArray" : "disableVertexAttribArray"](i);
        parts.reduce((from, [, size], i) => (gl.vertexAttribPointer(i, size, gl.FLOAT, false, step, from), from + size * 4), 0);
      },
      draw: () => gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0),
    };
  };
  const [nx, ny] = cut === "p" ? [140, 230] : [230, 144], [bx, by] = cut === "p" ? [18, 30] : [36, 22]; // under 65536 points, the most every phone can index
  const whole = model(VERT, FRAG, grid(nx, ny), [["at", 2]]), broken = model(BLOCK_VERT, BLOCK_FRAG, blocks(bx, by), [["mid", 2], ["corner", 3], ["side", 3]]);
  gl.clearColor(0.09, 0.13, 0.07, 1);
  gl.enable(gl.DEPTH_TEST);
  const texture = (img) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return t;
  };
  const scenes = [];
  return {
    add(n, pic, deep) {
      gl.activeTexture(gl.TEXTURE0);
      scenes[n] = { pic: texture(pic), deep: texture(deep), shape: pic.naturalWidth / pic.naturalHeight };
    },
    size(w, h) {
      Object.assign(canvas, { width: w, height: h });
      gl.viewport(0, 0, w, h);
    },
    draw(list, time, pointer, rush) {
      const aspect = canvas.width / canvas.height;
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const [n, t, burst] of list) {
        const { pic, deep, shape } = scenes[n], tall = cover(aspect, shape), s = SCENES[n];
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, deep);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, pic);
        const it = burst ? broken : whole;
        it.use();
        gl.uniform1i(it.slot("deep"), 1);
        gl.uniformMatrix4fv(it.slot("view"), false, matrix(camera(n, t, time, pointer), aspect));
        gl.uniform2f(it.slot("plane"), tall * shape, tall);
        for (const [k, v] of Object.entries({ far: s.far, burst, rush, time, wind: s.wind ?? 0, shape, scan: s.scan ? Math.max(0, 1 - Math.abs(t) * 2.4) : 0 })) gl.uniform1f(it.slot(k), v);
        if (burst) gl.uniform2f(it.slot("cell"), EDGE / bx, EDGE / by);
        else if (s.scan) gl.uniform3fv(it.slot("mark"), s.scan[cut].flat());
        it.draw();
      }
    },
    end: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}
