import { expect, it } from "vitest";
import { nextStop } from "./steps";

it("always finishes the change of scene, in the direction of the scroll, and leaves the rest of the page free", () => {
  const stops = [0, 700, 1500, 2300];
  expect(nextStop(stops, 0, 40)).toBe(700);
  expect(nextStop(stops, 700, 660)).toBe(0);
  expect(nextStop(stops, 700, 1499)).toBeNull(); // already there
  expect(nextStop(stops, 1500, 1600)).toBe(2300);
  expect(nextStop(stops, 2300, 2900)).toBeNull(); // below the story
  expect(nextStop(stops, 2900, 2200)).toBe(1500);
});
