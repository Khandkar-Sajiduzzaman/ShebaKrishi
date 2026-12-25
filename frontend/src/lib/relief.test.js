import { describe, expect, it } from "vitest";
import { Matrix4, PerspectiveCamera } from "three";
import { blocks, camera, grid, layers, SCENES, TAN } from "./relief";
import { place, tiles } from "./reliefFlat";
import { matrix } from "./reliefLite";

it("shows one scene at each step, two in between, and never one that has not loaded", () => {
  expect(layers(0)).toEqual([[0, 0, 0]]);
  expect(layers(4)).toEqual([[4, 0, 0]]);
  expect(layers(99)).toEqual([[4, 0, 0]]);
  expect(layers(1.5).map(([n]) => n)).toEqual([2, 1]);
  for (let p = 0; p <= 4; p += 0.01) expect(layers(p).length).toBeGreaterThan(0);
  expect(layers(3.2, 2)).toEqual([[1, 0, 0]]);
});

it("keeps the phone surface small enough for every phone to index", () => {
  for (const [x, y] of [[140, 230], [230, 144]]) {
    const { at, index } = grid(x, y);
    expect(at.length / 2).toBeLessThan(65536);
    expect(index.reduce((a, b) => Math.max(a, b))).toBe(at.length / 2 - 1);
  }
});

it("looks through the same camera on phones as three.js does on computers", () => {
  const view = camera(1, 0.3, 2, [0.4, -0.2]), eye = new PerspectiveCamera((Math.atan(TAN) * 360) / Math.PI, 1.6, 0.1, 20);
  eye.position.set(...view.eye);
  eye.lookAt(...view.look);
  eye.rotateZ(view.roll);
  eye.updateMatrixWorld();
  const want = new Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse).elements;
  matrix(view, 1.6).forEach((v, i) => expect(v).toBeCloseTo(want[i], 4));
  expect(SCENES).toHaveLength(5);
});

describe("the exploding blocks", () => {
  it("are solid: six sides each, few enough points for every phone", () => {
    const { at, index } = blocks(44, 27);
    expect(index).toHaveLength(44 * 27 * 36);
    expect(at.length / 8).toBeLessThan(65536);
    const deep = [...at.slice(0, 24 * 8)].filter((_, i) => i % 8 === 4);
    expect([Math.min(...deep), Math.max(...deep)]).toEqual([-0.5, 0.5]);
  });

  it("make one whole photo at rest, and turn and fly past the reader in a burst, also without WebGL", () => {
    const all = tiles(8, 5, () => 0.5), plane = [0.6, 0.36], at = (t, burst) => place(t, plane, 7, 3, burst, 0);
    expect(all.every((t) => at(t, 0).z === -3 && at(t, 0).turn([1, 2, 3]).join() === "1,2,3")).toBe(true);
    expect(Math.max(...all.map((t) => Math.abs(at(t, 0.8).x)))).toBeGreaterThan(Math.max(...all.map((t) => Math.abs(at(t, 0).x))));
    expect(at(all[0], 0.6).z).toBeGreaterThan(-3);
    expect(Math.hypot(...at(all[0], 0.6).turn([1, 2, 3]))).toBeCloseTo(Math.hypot(1, 2, 3)); // solid, not stretched
  });
});
