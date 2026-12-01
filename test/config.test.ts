// test/config.test.ts
import { describe, it, expect } from "vitest";
import { parseConfig, ZONE_PALETTE } from "../src/model/config";

const base = {
  type: "custom:visual-sprinkler-card",
  image: "/api/image/serve/abc/original",
  canvas: { width: 600, height: 400 },
  zones: [{ entity: "valve.test_zone_1", color: "#F9C74F" }],
};

describe("parseConfig", () => {
  it("rejects a config without an image", () => {
    expect(() => parseConfig({ ...base, image: undefined })).toThrow(/image/i);
  });

  it("rejects a sprinkler bound to an undeclared zone", () => {
    const raw = { ...base, sprinklers: [{ zone: "valve.test_zone_9", x: 1, y: 1, radius: 5 }] };
    expect(() => parseConfig(raw)).toThrow(/valve\.test_zone_9/);
  });

  it("applies defaults to a minimal sprinkler", () => {
    const raw = { ...base, sprinklers: [{ zone: "valve.test_zone_1", x: 15, y: 25, radius: 24 }] };
    const s = parseConfig(raw).sprinklers[0];
    expect(s.type).toBe("rotor");
    expect(s.arc).toBe(360);
    expect(s.heading).toBe(0);
    expect(s.speed).toBe(6);
    expect(s.beam).toBe(6);
    expect(s.blur).toBe(5);
  });

  it("treats a config without version as version 1", () => {
    expect(parseConfig(base).version).toBe(1);
  });

  it("clamps coordinates into the canvas", () => {
    const raw = { ...base, sprinklers: [{ zone: "valve.test_zone_1", x: -5, y: 140, radius: 21 }] };
    const s = parseConfig(raw).sprinklers[0];
    expect(s.x).toBe(0);
    expect(s.y).toBe(100);
  });

  it("drops a drip line with fewer than two points", () => {
    const raw = { ...base, drip_lines: [{ zone: "valve.test_zone_1", points: [[1, 1]] }] };
    expect(parseConfig(raw).drip_lines).toHaveLength(0);
  });

  it.each([
    [undefined, 0.8],
    [2.5, 2.5],
    [0, 0.1],
    [100, 4],
  ])("parses drip thickness %s as %s", (width, expected) => {
    const raw = {
      ...base,
      drip_lines: [
        {
          zone: "valve.test_zone_1",
          points: [
            [10, 10],
            [90, 90],
          ],
          width,
        },
      ],
    };
    expect(parseConfig(raw).drip_lines[0].width).toBe(expected);
  });

  it("floors arc, speed and beam at 1 rather than letting a zero through", () => {
    // A zero here divides by zero in render/animation.ts's duration math
    // (`2 * (arc - beam) / speed`) and produces the literal CSS token
    // "Infinitys", which the browser drops — the head silently stops.
    const raw = {
      ...base,
      sprinklers: [{ zone: "valve.test_zone_1", x: 1, y: 1, radius: 5, arc: 0, speed: 0, beam: 0 }],
    };
    const s = parseConfig(raw).sprinklers[0];
    expect(s.arc).toBe(1);
    expect(s.speed).toBe(1);
    expect(s.beam).toBe(1);
  });

  it("floors a negative arc, speed or beam at 1 too", () => {
    const raw = {
      ...base,
      sprinklers: [
        { zone: "valve.test_zone_1", x: 1, y: 1, radius: 5, arc: -10, speed: -10, beam: -10 },
      ],
    };
    const s = parseConfig(raw).sprinklers[0];
    expect(s.arc).toBe(1);
    expect(s.speed).toBe(1);
    expect(s.beam).toBe(1);
  });

  it("falls back to a palette colour for zones declared without one", () => {
    const raw = {
      ...base,
      zones: [{ entity: "valve.test_zone_1" }, { entity: "valve.test_zone_2" }],
    };
    const zones = parseConfig(raw).zones;
    expect(zones[0].color).toBe(ZONE_PALETTE[0]);
    expect(zones[1].color).toBe(ZONE_PALETTE[1]);
    expect(zones[0].color).not.toBe(zones[1].color);
  });
});
