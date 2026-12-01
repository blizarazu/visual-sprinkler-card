// test/geometry.test.ts
import { describe, it, expect } from "vitest";
import {
  sectorPath,
  normalizeAngle,
  headingFromDelta,
  headMarkerRadius,
  lineWeight,
} from "../src/model/geometry";

describe("normalizeAngle", () => {
  it("wraps negative and over-full turns into [0, 360)", () => {
    expect(normalizeAngle(-90)).toBe(270);
    expect(normalizeAngle(450)).toBe(90);
    expect(normalizeAngle(360)).toBe(0);
  });
});

describe("headingFromDelta", () => {
  it("maps screen deltas to compass bearings", () => {
    expect(headingFromDelta(0, -10)).toBeCloseTo(0); // up
    expect(headingFromDelta(10, 0)).toBeCloseTo(90); // right
    expect(headingFromDelta(0, 10)).toBeCloseTo(180); // down
    expect(headingFromDelta(-10, 0)).toBeCloseTo(270); // left
  });
});

describe("sectorPath", () => {
  it("draws a full circle when the arc covers the whole turn", () => {
    const d = sectorPath(10, 360, 0);
    expect(d).toMatch(/^M -10 0 A 10 10/);
    expect(d).not.toContain("L 0 0");
  });

  it("draws a wedge starting at the origin for a partial arc", () => {
    expect(sectorPath(10, 90, 0)).toMatch(/^M 0 0 L /);
  });

  it("sets the large-arc flag only past 180 degrees", () => {
    const largeArcFlag = (d: string) => d.match(/A [\d.]+ [\d.]+ 0 (\d) \d/)![1];
    expect(largeArcFlag(sectorPath(10, 90, 0))).toBe("0");
    expect(largeArcFlag(sectorPath(10, 270, 0))).toBe("1");
  });

  it("points a 90-degree sector centred on east to the right half", () => {
    // Bearings 45 and 135 in SVG's y-down space both land at x = +7.07,
    // so every point of the wedge sits east of the origin.
    expect(sectorPath(10, 90, 90)).toContain("L 7.07 -7.07");
    expect(sectorPath(10, 90, 90)).toContain("7.07 7.07");
    // The mirror case catches a sign error the east case alone would miss.
    expect(sectorPath(10, 90, 270)).toContain("L -7.07 7.07");
    expect(sectorPath(10, 90, 270)).toContain("-7.07 -7.07");
  });
});

describe("headMarkerRadius", () => {
  it("scales with the canvas width", () => {
    const small = headMarkerRadius({ width: 600, height: 400 });
    const large = headMarkerRadius({ width: 4032, height: 3024 });
    expect(large).toBeGreaterThan(small);
    expect(large).toBeCloseTo(4032 * 0.008, 5);
  });

  it("never drops below a visible floor on a tiny canvas", () => {
    expect(headMarkerRadius({ width: 10, height: 10 })).toBe(3);
  });
});

describe("lineWeight", () => {
  it("scales with the canvas width, proportionally to headMarkerRadius", () => {
    const small = lineWeight({ width: 600, height: 400 });
    const large = lineWeight({ width: 4032, height: 3024 });
    expect(large).toBeGreaterThan(small);
    expect(large).toBeCloseTo(headMarkerRadius({ width: 4032, height: 3024 }) / 3, 5);
  });

  it("never drops below a visible floor on a tiny canvas", () => {
    expect(lineWeight({ width: 10, height: 10 })).toBe(1);
  });
});
