// test/canvas.test.ts
import { describe, it, expect, vi } from "vitest";
import "../src/editor/canvas";
import { parseConfig } from "../src/model/config";
import { sweepLimits } from "../src/model/geometry";

const config = parseConfig({
  type: "custom:visual-sprinkler-card",
  image: "/api/image/serve/abc/original",
  canvas: { width: 600, height: 400 },
  zones: [{ entity: "valve.test_zone_1", color: "#F9C74F" }],
  sprinklers: [],
});

function mount(tool: string) {
  const el = document.createElement("visual-sprinkler-canvas") as any;
  el.config = config;
  el.tool = tool;
  el.activeZone = "valve.test_zone_1";
  document.body.appendChild(el);
  return el;
}

// jsdom does not compute layout: the <svg>'s own rect must be fixed, since
// that is where the coordinate converter reads it from. Call this after
// awaiting el.updateComplete.
function stubLayout(el: any) {
  el.shadowRoot.querySelector("svg").getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 600,
    height: 400,
  });
}

// `target` defaults to the <svg> itself (the tests below that place, select
// or deselect against empty space rely on exactly that default) — but a
// gesture that starts on an existing element (a head, the rim handle) has
// to be dispatched on that element's own node so `ev.target.closest(...)`
// resolves the way a real pointerdown would; `ev.currentTarget` is still
// the outer <svg> once the event bubbles there, which is what `_toPercent`
// reads the rect from either way.
function pointer(el: HTMLElement, type: string, x: number, y: number, target?: Element) {
  (target ?? el.shadowRoot!.querySelector("svg")!).dispatchEvent(
    Object.assign(new Event(type, { bubbles: true }), { clientX: x, clientY: y, pointerId: 1 }),
  );
}

// Shared by the gesture tests below: one head already on the plan, at
// (15%, 25%) of a 600x400 canvas, i.e. viewBox (90, 100).
function configWithHead() {
  return parseConfig({
    type: "custom:visual-sprinkler-card",
    image: "/api/image/serve/abc/original",
    canvas: { width: 600, height: 400 },
    zones: [{ entity: "valve.test_zone_1", color: "#F9C74F" }],
    sprinklers: [{ zone: "valve.test_zone_1", x: 15, y: 25, radius: 24, arc: 85, heading: 120 }],
  });
}

describe("visual-sprinkler-canvas", () => {
  it("places a sprinkler where the plan is clicked", async () => {
    const el = mount("sprinkler");
    await el.updateComplete;
    stubLayout(el);
    const changed = vi.fn();
    el.addEventListener("plan-changed", changed);
    pointer(el, "pointerdown", 120, 200); // 20% x, 50% y
    expect(changed).toHaveBeenCalled();
    const s = changed.mock.calls[0][0].detail.sprinklers[0];
    expect(s.x).toBeCloseTo(20, 0);
    expect(s.y).toBeCloseTo(50, 0);
    expect(s.zone).toBe("valve.test_zone_1");
  });

  it("does not place anything with the select tool", async () => {
    const el = mount("select");
    await el.updateComplete;
    stubLayout(el);
    const changed = vi.fn();
    el.addEventListener("plan-changed", changed);
    pointer(el, "pointerdown", 120, 200);
    expect(changed).not.toHaveBeenCalled();
  });

  it("adds a vertex per click while drawing drip tubing", async () => {
    const el = mount("drip");
    await el.updateComplete;
    stubLayout(el);
    const changed = vi.fn();
    el.addEventListener("plan-changed", changed);
    pointer(el, "pointerdown", 50, 50);
    pointer(el, "pointerdown", 150, 50);
    expect(changed).not.toHaveBeenCalled();
    await el.updateComplete;
    el.shadowRoot.querySelector(".actions button").click();
    expect(changed).toHaveBeenCalledTimes(1);
    const last = changed.mock.calls.at(-1)![0].detail;
    expect(last.drip_lines[0].points).toHaveLength(2);
  });

  it("never emits coordinates outside the canvas", async () => {
    const el = mount("sprinkler");
    await el.updateComplete;
    stubLayout(el);
    const changed = vi.fn();
    el.addEventListener("plan-changed", changed);
    pointer(el, "pointerdown", -40, 999);
    const s = changed.mock.calls[0][0].detail.sprinklers[0];
    expect(s.x).toBeGreaterThanOrEqual(0);
    expect(s.y).toBeLessThanOrEqual(100);
  });

  it("shows water for every zone while previewing", async () => {
    const el = mount("select");
    el.config = parseConfig({
      type: "custom:visual-sprinkler-card",
      image: "/api/image/serve/abc/original",
      canvas: { width: 600, height: 400 },
      zones: [{ entity: "valve.test_zone_1", color: "#F9C74F" }],
      sprinklers: [{ zone: "valve.test_zone_1", x: 15, y: 25, radius: 24, arc: 85, heading: 120 }],
    });
    el.preview = true;
    await el.updateComplete;
    expect(el.shadowRoot.querySelectorAll("[data-water]").length).toBeGreaterThan(0);
  });

  // Everything below covers gestures the tests above don't: a drag that
  // spans pointerdown/pointermove/pointerup, and a KeyboardEvent-driven
  // shortcut.

  it("drags a selected head to a new position, emitting exactly once on release", async () => {
    const el = mount("select");
    el.config = configWithHead();
    await el.updateComplete;
    stubLayout(el);
    const changed = vi.fn();
    el.addEventListener("plan-changed", changed);

    const headHit = el.shadowRoot.querySelector('[data-vsc-head="0"]');
    expect(headHit).not.toBeNull();

    // Press exactly on the head's own centre (15%, 25% -> viewBox 90, 100).
    pointer(el, "pointerdown", 90, 100, headHit);
    expect(changed).not.toHaveBeenCalled();

    // Drag to (30%, 30%) -> viewBox (180, 120).
    pointer(el, "pointermove", 180, 120);
    expect(changed).not.toHaveBeenCalled();

    pointer(el, "pointerup", 180, 120);
    expect(changed).toHaveBeenCalledTimes(1);
    const moved = changed.mock.calls[0][0].detail.sprinklers[0];
    expect(moved.x).toBeCloseTo(30, 0);
    expect(moved.y).toBeCloseTo(30, 0);

    // A plain click with no movement in between must not emit at all: the
    // head is still tracked at its original (15, 25) since `el.config` was
    // never fed the previous emission back in.
    changed.mockClear();
    pointer(el, "pointerdown", 90, 100, headHit);
    pointer(el, "pointerup", 90, 100);
    expect(changed).not.toHaveBeenCalled();
  });

  it("drags the rim handle to set radius and heading together", async () => {
    const el = mount("select");
    el.config = configWithHead();
    el.selection = { kind: "sprinkler", index: 0 };
    await el.updateComplete;
    stubLayout(el);
    const changed = vi.fn();
    el.addEventListener("plan-changed", changed);

    const handle = el.shadowRoot.querySelector('[data-vsc-handle="0"]');
    expect(handle).not.toBeNull();

    // Head centre is viewBox (90, 100). A point 50 units straight right
    // of it is due east: independently, that is heading 90 and a radius of
    // 50 viewBox units expressed as a percent of the 600-wide canvas.
    pointer(
      el,
      "pointerdown",
      Number(handle.getAttribute("cx")),
      Number(handle.getAttribute("cy")),
      handle,
    );
    pointer(el, "pointermove", 90 + 50, 100);
    pointer(el, "pointerup", 90 + 50, 100);
    expect(changed).toHaveBeenCalledTimes(1);
    const east = changed.mock.calls[0][0].detail.sprinklers[0];
    expect(east.heading).toBeCloseTo(90, 0);
    expect(east.radius).toBeCloseTo((50 / 600) * 100, 1);

    // A point straight below centre is due south: heading 180.
    changed.mockClear();
    pointer(
      el,
      "pointerdown",
      Number(handle.getAttribute("cx")),
      Number(handle.getAttribute("cy")),
      handle,
    );
    pointer(el, "pointermove", 90, 100 + 50);
    pointer(el, "pointerup", 90, 100 + 50);
    expect(changed).toHaveBeenCalledTimes(1);
    const south = changed.mock.calls[0][0].detail.sprinklers[0];
    expect(south.heading).toBeCloseTo(180, 0);
  });

  it("keeps full-turn sweep handles usable at the edge while watering is simulated", async () => {
    const el = mount("select");
    const original = configWithHead();
    el.config = {
      ...original,
      sprinklers: [{ ...original.sprinklers[0], x: 2, y: 3, heading: 180, arc: 360 }],
    };
    el.selection = { kind: "sprinkler", index: 0 };
    el.preview = true;
    await el.updateComplete;
    stubLayout(el);

    const grab = (edge: string) => {
      const handle = el.shadowRoot.querySelector(`[data-vsc-arc="${edge}"]`)!;
      const [x, y] = handle.getAttribute("transform").slice(10, -1).split(",").map(Number);
      const radius = Number(handle.querySelector("circle").getAttribute("r"));
      expect(x - radius).toBeGreaterThanOrEqual(0);
      expect(y - radius).toBeGreaterThanOrEqual(0);
      expect(x + radius).toBeLessThanOrEqual(600);
      expect(y + radius).toBeLessThanOrEqual(400);
      return { handle, x, y, radius };
    };
    const start = grab("start");
    const end = grab("end");
    expect(Math.hypot(start.x - end.x, start.y - end.y)).toBeGreaterThanOrEqual(
      start.radius + end.radius,
    );

    const changed = vi.fn();
    el.addEventListener("plan-changed", changed);
    pointer(el, "pointerdown", start.x, start.y, start.handle);
    pointer(el, "pointermove", start.x + 65, start.y);
    pointer(el, "pointerup", start.x + 65, start.y);

    expect(changed).toHaveBeenCalledTimes(1);
    const { arc, heading } = changed.mock.calls[0][0].detail.sprinklers[0];
    expect(arc).toBeGreaterThan(270);
    expect(arc).toBeLessThan(360);
    expect(sweepLimits(arc, heading).end % 360).toBeCloseTo(0, 1);
  });

  it("Escape discards a draft with two points without changing the saved plan", async () => {
    const el = mount("drip");
    await el.updateComplete;
    stubLayout(el);
    const changed = vi.fn();
    el.addEventListener("plan-changed", changed);

    pointer(el, "pointerdown", 50, 50);
    pointer(el, "pointerdown", 150, 50);
    const surface = el.shadowRoot.querySelector("svg");
    surface.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    pointer(el, "pointerdown", 250, 50);
    await el.updateComplete;
    expect(el.shadowRoot.querySelector(".actions button").disabled).toBe(true);
    expect(changed).not.toHaveBeenCalled();
  });

  it("moves a saved drip vertex and commits one edit on release", async () => {
    const el = mount("drip");
    el.config = {
      ...config,
      drip_lines: [
        {
          zone: "valve.test_zone_1",
          width: 0.8,
          points: [
            [20, 20],
            [60, 20],
          ],
        },
      ],
    };
    el.selection = { kind: "drip", index: 0 };
    await el.updateComplete;
    stubLayout(el);
    const changed = vi.fn();
    el.addEventListener("plan-changed", changed);
    pointer(el, "pointerdown", 120, 80, el.shadowRoot.querySelector("[data-vsc-vertex]"));
    pointer(el, "pointermove", 240, 200);
    expect(changed).not.toHaveBeenCalled();
    pointer(el, "pointerup", 240, 200);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0][0].detail.drip_lines[0].points).toEqual([
      [40, 50],
      [60, 20],
    ]);
  });

  // A double-click's second click fires its own `pointerdown` (adding its
  // own vertex) before the `dblclick` that finishes the run — without
  // dropping that extra vertex first, the saved run ends with a duplicated
  // trailing point that a plain Enter-to-finish never produces.
  it("finishing a drip run by double-click does not duplicate the trailing point", async () => {
    const el = mount("drip");
    await el.updateComplete;
    stubLayout(el);
    const changed = vi.fn();
    el.addEventListener("plan-changed", changed);

    pointer(el, "pointerdown", 50, 50);
    pointer(el, "pointerdown", 150, 50);
    // The second click of the double-click: its own pointerdown fires first...
    pointer(el, "pointerdown", 200, 50);
    // ...then the browser fires dblclick.
    const svgEl = el.shadowRoot!.querySelector("svg")!;
    svgEl.dispatchEvent(new Event("dblclick", { bubbles: true }));

    const last = changed.mock.calls.at(-1)![0].detail;
    expect(last.drip_lines[0].points).toHaveLength(2);
  });

  // The selection ring/rim-handle outline used fixed viewBox stroke widths,
  // exactly the same failure mode already fixed for the head marker: on a
  // multi-thousand-pixel photo they read as hairlines.
  it("scales the selection ring's stroke width with the canvas size", async () => {
    const bigConfig = parseConfig({
      type: "custom:visual-sprinkler-card",
      image: "/api/image/serve/abc/original",
      canvas: { width: 4032, height: 3024 },
      zones: [{ entity: "valve.test_zone_1", color: "#F9C74F" }],
      sprinklers: [{ zone: "valve.test_zone_1", x: 15, y: 25, radius: 24, arc: 85, heading: 120 }],
    });

    const small = mount("select");
    small.config = configWithHead();
    small.selection = { kind: "sprinkler", index: 0 };
    await small.updateComplete;

    const big = document.createElement("visual-sprinkler-canvas") as any;
    big.config = bigConfig;
    big.tool = "select";
    big.activeZone = "valve.test_zone_1";
    big.selection = { kind: "sprinkler", index: 0 };
    document.body.appendChild(big);
    await big.updateComplete;

    const smallRing = small.shadowRoot.querySelector(".vsc-selection circle");
    const bigRing = big.shadowRoot.querySelector(".vsc-selection circle");
    const smallWidth = Number(smallRing.getAttribute("stroke-width"));
    const bigWidth = Number(bigRing.getAttribute("stroke-width"));
    expect(bigWidth).toBeGreaterThan(smallWidth);
  });
});
