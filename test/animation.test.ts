// test/animation.test.ts
import { describe, it, expect } from "vitest";
import { sprinklerAnimation } from "../src/render/animation";
import type { SprinklerConfig } from "../src/types";

const rotor: SprinklerConfig = {
  zone: "valve.test_zone_1",
  x: 20,
  y: 8,
  radius: 21,
  arc: 90,
  heading: 135,
  type: "rotor",
  speed: 45,
  beam: 26,
  blur: 2.4,
};

describe("sprinklerAnimation", () => {
  it("gives a rotor a rotation sweep and no opacity pulse", () => {
    const a = sprinklerAnimation(rotor, 0);
    expect(a.css).toContain("rotate(");
    expect(a.css).not.toContain("opacity");
  });

  it("gives a spray head an opacity pulse and no rotation", () => {
    const a = sprinklerAnimation({ ...rotor, type: "spray" }, 0);
    expect(a.css).toContain("opacity");
    expect(a.css).not.toContain("rotate(");
  });

  it("sweeps between the arc edges inset by half a beam", () => {
    const a = sprinklerAnimation(rotor, 0);
    // arc 90 centred on 135 -> edges at 90 and 180; beam 26 -> 103 and 167
    expect(a.css).toContain("rotate(103");
    expect(a.css).toContain("rotate(167");
  });

  it("derives duration from sweep span and speed", () => {
    // (90 - 26) degrees of travel at 45 degrees/s, there and back = 2.844s
    expect(sprinklerAnimation(rotor, 0).css).toMatch(/2\.84\d*s/);
  });

  it("never emits a duration below the floor", () => {
    const narrow = { ...rotor, arc: 30, beam: 26, speed: 200 };
    const seconds = Number(sprinklerAnimation(narrow, 0).css.match(/([\d.]+)s/)![1]);
    expect(seconds).toBeGreaterThanOrEqual(1.5);
  });

  it("starts every head immediately regardless of its index", () => {
    for (const index of [0, 3]) {
      expect(sprinklerAnimation(rotor, index).css).not.toContain("animation-delay");
    }
  });

  it("gives each head a unique keyframe name", () => {
    expect(sprinklerAnimation(rotor, 0).name).not.toBe(sprinklerAnimation(rotor, 1).name);
  });

  it("sweeps the full turn for a 360-degree rotor", () => {
    const css = sprinklerAnimation({ ...rotor, arc: 360 }, 0).css;
    expect(css).toContain("rotate(315deg)");
    expect(css).toContain("rotate(675deg)");
  });

  // The editor's canvas renders the *unparsed* config (plan-changed's
  // detail is never re-validated — see canvas.ts), so a `speed: 0` typed
  // into the panel reaches this function directly, before `parseConfig`'s
  // own floor ever runs. `360 / 0` is `Infinity`, and `Math.max(1.5,
  // Infinity)` is still `Infinity` — the existing floor does not catch a
  // non-finite duration, only a too-small one. Without a guard here, the
  // emitted CSS reads `animation-duration: Infinitys`, an invalid
  // declaration the browser drops silently.
  it("never emits a non-finite duration for a zero or NaN speed", () => {
    const zeroSpeedFullTurn = sprinklerAnimation({ ...rotor, arc: 360, speed: 0 }, 0).css;
    expect(zeroSpeedFullTurn).not.toContain("Infinity");
    expect(zeroSpeedFullTurn).toMatch(/animation-duration: 1\.5s/);

    const zeroSpeedPartial = sprinklerAnimation({ ...rotor, speed: 0 }, 0).css;
    expect(zeroSpeedPartial).not.toContain("Infinity");
    expect(zeroSpeedPartial).toMatch(/animation-duration: 1\.5s/);

    const nanSpeed = sprinklerAnimation({ ...rotor, speed: Number.NaN }, 0).css;
    expect(nanSpeed).not.toContain("NaN");
    expect(nanSpeed).toMatch(/animation-duration: 1\.5s/);
  });
});
