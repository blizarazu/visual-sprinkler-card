// test/plan.test.ts
import { describe, it, expect } from "vitest";
import { render } from "lit";
import { renderPlan } from "../src/render/plan";
import { sectorPath } from "../src/model/geometry";
import { parseConfig } from "../src/model/config";

const config = parseConfig({
  type: "custom:visual-sprinkler-card",
  image: "/api/image/serve/abc/original",
  canvas: { width: 525, height: 472 },
  zones: [
    { entity: "valve.demo_zone_1", color: "#F9C74F" },
    { entity: "valve.demo_zone_4", color: "#C77DFF" },
  ],
  sprinklers: [{ zone: "valve.demo_zone_1", x: 20, y: 8, radius: 21, arc: 90, heading: 135 }],
  drip_lines: [
    {
      zone: "valve.demo_zone_4",
      points: [
        [10, 10],
        [90, 10],
      ],
    },
  ],
});

function draw(open: string[]): HTMLElement {
  const host = document.createElement("div");
  render(renderPlan(config, new Set(open)), host);
  return host;
}

describe("renderPlan", () => {
  it("sets the viewBox from the canvas dimensions", () => {
    expect(draw([]).querySelector("svg")!.getAttribute("viewBox")).toBe("0 0 525 472");
  });

  it("draws the garden image", () => {
    expect(draw([]).querySelector("image")!.getAttribute("href")).toBe(
      "/api/image/serve/abc/original",
    );
  });

  it("always draws every sprinkler head", () => {
    expect(draw([]).querySelectorAll("[data-head]")).toHaveLength(1);
  });

  it("draws no water while the zone is closed", () => {
    expect(draw([]).querySelectorAll("[data-water]")).toHaveLength(0);
  });

  it("draws water once the zone is open", () => {
    expect(draw(["valve.demo_zone_1"]).querySelectorAll("[data-water]").length).toBeGreaterThan(0);
  });

  it("keeps the drip trace visible when its zone is closed", () => {
    expect(draw([]).querySelectorAll("[data-drip-trace]")).toHaveLength(1);
  });

  it("adds flowing dashes only while the drip zone is open", () => {
    expect(draw([]).querySelectorAll("[data-drip-flow]")).toHaveLength(0);
    expect(draw(["valve.demo_zone_4"]).querySelectorAll("[data-drip-flow]")).toHaveLength(1);
  });

  it("renders the configured thickness on both the trace and the flow", () => {
    const host = document.createElement("div");
    const line = { ...config.drip_lines[0], width: 1.2 };
    render(renderPlan({ ...config, drip_lines: [line] }, new Set([line.zone])), host);
    for (const el of host.querySelectorAll("polyline"))
      expect(Number(el.getAttribute("stroke-width"))).toBeCloseTo(
        (1.2 / 100) * config.canvas.width,
      );
  });

  // A fixed `stroke-width="1.5"` reads as a hairline (or nothing at all)
  // on a multi-thousand-pixel phone photo, exactly like the head marker
  // constant this same fix already corrected. The drip trace's width must
  // scale with the canvas the same way.
  it("scales the drip trace's stroke width with the canvas size", () => {
    const bigConfig = parseConfig({
      ...JSON.parse(JSON.stringify(config)),
      canvas: { width: 4032, height: 3024 },
    });
    const host = document.createElement("div");
    render(renderPlan(bigConfig, new Set([])), host);
    const smallWidth = Number(
      draw([]).querySelector("[data-drip-trace]")!.getAttribute("stroke-width"),
    );
    const bigWidth = Number(host.querySelector("[data-drip-trace]")!.getAttribute("stroke-width"));
    expect(bigWidth).toBeGreaterThan(smallWidth);
  });

  it("tags each head with its zone entity so the card can bind taps", () => {
    expect(draw([]).querySelector("[data-head]")!.getAttribute("data-zone")).toBe(
      "valve.demo_zone_1",
    );
  });

  // Critical: the reduced-motion state previously had zero test coverage at
  // all — a rename of animation.ts's per-index class token would silently
  // stop this static heading rule from matching, and every rotor would
  // point north under `prefers-reduced-motion: reduce` with nothing to
  // catch it.
  describe("reduced motion", () => {
    it("emits a @media (prefers-reduced-motion: reduce) block naming the shared marker and drip-flow classes", () => {
      const style = draw(["valve.demo_zone_1", "valve.demo_zone_4"]).querySelector(
        "style",
      )!.textContent!;
      const reducedMotionBlock = style.match(
        /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n {4}\}/,
      );
      expect(reducedMotionBlock).not.toBeNull();
      expect(reducedMotionBlock![1]).toContain("vsc-sprinkler-anim");
      expect(reducedMotionBlock![1]).toContain("vsc-drip-flow");
    });

    it("draws the complete oriented coverage of a partial rotor when motion is reduced", () => {
      const plan = draw(["valve.demo_zone_1"]);
      const staticCoverage = plan.querySelector(".vsc-water-static")!;
      const beam = plan.querySelector(".vsc-water-rotor")!;
      expect(staticCoverage.getAttribute("d")).toBe(sectorPath(110.25, 90, 135));
      expect(beam.getAttribute("d")).not.toBe(staticCoverage.getAttribute("d"));
    });

    it("draws a full disc, shown only under reduced motion, for a full-turn rotor", () => {
      const fullTurnConfig = parseConfig({
        type: "custom:visual-sprinkler-card",
        image: "/api/image/serve/abc/original",
        canvas: { width: 525, height: 472 },
        zones: [{ entity: "valve.demo_zone_1", color: "#F9C74F" }],
        sprinklers: [{ zone: "valve.demo_zone_1", x: 20, y: 8, radius: 21, arc: 360, heading: 0 }],
      });
      const host = document.createElement("div");
      render(renderPlan(fullTurnConfig, new Set(["valve.demo_zone_1"])), host);

      // The narrow animated beam plus the static full-disc stand-in.
      expect(host.querySelectorAll("[data-water]")).toHaveLength(2);
      const staticDisc = host.querySelector(".vsc-water-static");
      expect(staticDisc).not.toBeNull();
      expect(staticDisc!.getAttribute("d")).toMatch(/^M -\d+(\.\d+)? 0 A/);

      const style = host.querySelector("style")!.textContent!;
      expect(style).toContain(".vsc-water-static {\n      display: none;\n    }");
      const reducedMotionBlock = style.match(
        /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n {4}\}/,
      )![1];
      expect(reducedMotionBlock).toContain(".vsc-water-static {\n        display: block;\n      }");

      // The intent is replacement, not an overlay: both paths share the
      // same gradient, so leaving the animated beam visible (its running
      // animation stopped by `animation: none`, but still painted at a
      // frozen heading) would show a brighter wedge on top of the disc.
      // The animated path must be hidden whenever the static disc is shown.
      const animatedBeam = host.querySelector("[data-water]:not(.vsc-water-static)") as Element;
      expect(animatedBeam).not.toBeNull();
      const animatedBeamClasses = animatedBeam.getAttribute("class")!.split(/\s+/);
      const hidingClass = animatedBeamClasses.find(
        (c) => c !== "vsc-sprinkler-anim" && !c.startsWith("vsc-sprinkler-anim-"),
      );
      expect(
        hidingClass,
        "the animated beam needs a class the reduced-motion rule can hide",
      ).not.toBeUndefined();
      expect(reducedMotionBlock).toContain(`.${hidingClass} {\n        display: none;\n      }`);
    });
  });
});
