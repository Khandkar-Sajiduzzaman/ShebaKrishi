import { describe, expect, it } from "vitest";
import { qtyOk, taka } from "./utils";

describe("taka", () => {
  it("groups digits the South Asian way", () => {
    expect(taka(46)).toBe("৳46");
    expect(taka(9550)).toBe("৳9,550");
    expect(taka(1860000)).toBe("৳18,60,000");
  });
});

describe("qtyOk (buyer order quantity)", () => {
  it.each([
    ["10", 200, true],
    ["200", 200, true],
    ["0", 200, false],
    ["5", 200, false],
    ["15", 200, false],
    ["210", 200, false],
    ["-10", 200, false],
    ["", 200, false],
    ["abc", 200, false],
    ["20.5", 200, false],
  ])("qtyOk(%j, %i) is %s", (value, max, ok) => {
    expect(qtyOk(value, max)).toBe(ok);
  });
});
