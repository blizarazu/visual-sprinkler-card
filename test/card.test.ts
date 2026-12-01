// test/card.test.ts
import { afterEach, describe, it, expect, vi } from "vitest";
import "../src/card";

const config = {
  type: "custom:visual-sprinkler-card",
  image: "/api/image/serve/abc/original",
  canvas: { width: 525, height: 472 },
  zones: [{ entity: "valve.demo_zone_1", color: "#F9C74F" }],
  sprinklers: [{ zone: "valve.demo_zone_1", x: 20, y: 8, radius: 21, arc: 90, heading: 135 }],
};

afterEach(() => document.body.replaceChildren());

function mount(states: Record<string, string> = {}) {
  const el = document.createElement("visual-sprinkler-card") as any;
  el.setConfig(config);
  el.hass = {
    states: Object.fromEntries(
      Object.entries({ "valve.demo_zone_1": "closed", ...states }).map(([k, v]) => [
        k,
        { entity_id: k, state: v, attributes: {} },
      ]),
    ),
    callService: vi.fn(),
  };
  document.body.appendChild(el);
  return el;
}

describe("visual-sprinkler-card", () => {
  it("throws a readable error on an invalid config", () => {
    const el = document.createElement("visual-sprinkler-card") as any;
    expect(() => el.setConfig({ type: "custom:visual-sprinkler-card" })).toThrow(/image/i);
  });

  it("renders the plan once it has a config and a hass", async () => {
    const el = mount();
    await el.updateComplete;
    expect(el.shadowRoot.querySelector("svg")).not.toBeNull();
  });

  it("applies a named theme to the entire card and removes overrides when returning to the dashboard theme", async () => {
    const el = mount();
    el.setConfig({ ...config, theme: "Garden", show_legend: true });
    const themes = {
      darkMode: false,
      themes: {
        Garden: {
          "ha-card-border-width": "2px",
          modes: {
            light: { "ha-card-background": "#fff" },
            dark: { "ha-card-background": "#222" },
          },
        },
      },
    };
    el.hass = { ...el.hass, themes };
    await el.updateComplete;
    const card = el.shadowRoot.querySelector("ha-card");
    expect(card.querySelector(".plan svg")).not.toBeNull();
    expect(card.querySelector(".legend button")).not.toBeNull();
    expect(card.style.getPropertyValue("--ha-card-border-width")).toBe("2px");
    expect(card.style.getPropertyValue("--ha-card-background")).toBe("#fff");
    el.hass = { ...el.hass, themes: { ...themes, darkMode: true } };
    await el.updateComplete;
    expect(card.style.getPropertyValue("--ha-card-background")).toBe("#222");
    el.setConfig(config);
    await el.updateComplete;
    expect(card.style.getPropertyValue("--ha-card-border-width")).toBe("");
    expect(card.style.getPropertyValue("--ha-card-background")).toBe("");
  });

  it("toggles all coverage independently of real irrigation or valve services", async () => {
    const el = mount({ "valve.demo_zone_1": "open" });
    el.setConfig({ ...config, show_coverage: true, show_coverage_button: true });
    await el.updateComplete;
    const root = el.shadowRoot;
    root.querySelector(".coverage-toggle").click();
    await el.updateComplete;
    expect(root.querySelector(".vsc-coverage")).toBeNull();
    expect(root.querySelector("[data-water]")).not.toBeNull();
    expect(el.hass.callService).not.toHaveBeenCalled();
    el.setConfig({ ...config, show_coverage_button: true, show_coverage: false });
    el.hass = { ...el.hass, states: {} };
    await el.updateComplete;
    root.querySelector(".coverage-toggle").click();
    await el.updateComplete;
    expect(root.querySelector(".vsc-coverage")).not.toBeNull();
    expect(root.querySelector("[data-water]")).toBeNull();
  });

  it("keeps coverage controls optional and restores configured visibility when hidden", async () => {
    const el = mount();
    await el.updateComplete;
    const root = el.shadowRoot;
    expect(root.querySelector(".coverage-toggle, .vsc-coverage")).toBeNull();
    el.setConfig({ ...config, show_coverage_button: true });
    await el.updateComplete;
    root.querySelector(".coverage-toggle").click();
    await el.updateComplete;
    expect(root.querySelector(".vsc-coverage")).not.toBeNull();
    el.setConfig(config);
    await el.updateComplete;
    expect(root.querySelector(".coverage-toggle, .vsc-coverage")).toBeNull();
    el.setConfig({ ...config, show_coverage: true });
    await el.updateComplete;
    expect(root.querySelector(".vsc-coverage")).not.toBeNull();
    expect(root.querySelector(".coverage-toggle")).toBeNull();
  });

  it("treats a valve reporting open as an open zone", async () => {
    const el = mount({ "valve.demo_zone_1": "open" });
    await el.updateComplete;
    expect(el.shadowRoot.querySelectorAll("[data-water]").length).toBeGreaterThan(0);
  });

  it("treats a switch reporting on as an open zone", async () => {
    const el = mount({ "valve.demo_zone_1": "on" });
    await el.updateComplete;
    expect(el.shadowRoot.querySelectorAll("[data-water]").length).toBeGreaterThan(0);
  });

  it("opens the zone entity when a head is tapped", async () => {
    const el = mount();
    await el.updateComplete;
    el.shadowRoot
      .querySelector("[data-head]")
      .dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
    expect(el.hass.callService).toHaveBeenCalledWith("valve", "open_valve", {
      entity_id: "valve.demo_zone_1",
    });
  });

  it("controls a drip-only zone and animates only after Home Assistant confirms", async () => {
    const entity = "switch.drip";
    const el = mount({ [entity]: "off" });
    el.setConfig({
      ...config,
      zones: [...config.zones, { entity, name: "Drip", color: "#d2a7ff" }],
      drip_lines: [
        {
          zone: entity,
          points: [
            [20, 20],
            [80, 20],
          ],
        },
      ],
    });
    await el.updateComplete;
    const button = el.shadowRoot.querySelector('.map-button[data-entity="switch.drip"]');
    expect(button.textContent.trim()).toBe("");
    expect(button.childElementCount).toBe(0);
    expect(button.getAttribute("aria-label")).toBe("Drip · Off · Start watering");
    button.click();
    button.click();
    await el.updateComplete;
    expect(el.hass.callService).toHaveBeenCalledTimes(1);
    expect(el.hass.callService).toHaveBeenCalledWith("switch", "turn_on", { entity_id: entity });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    expect(button.getAttribute("aria-label")).toBe("Drip · Starting…");
    expect(el.shadowRoot.querySelector("[data-drip-flow]")).toBeNull();

    const hass = el.hass;
    el.hass = { ...hass, states: { ...hass.states, [entity]: { state: "on", attributes: {} } } };
    await el.updateComplete;
    expect(el.shadowRoot.querySelector("[data-drip-flow]")).not.toBeNull();
    expect(button.getAttribute("aria-disabled")).toBe("false");
    expect(button.getAttribute("aria-label")).toBe("Drip · Watering · Stop watering");
    button.click();
    expect(hass.callService).toHaveBeenLastCalledWith("switch", "turn_off", { entity_id: entity });
  });

  it("prevents commands in preview and when the entity is unavailable", async () => {
    const el = mount();
    el.preview = true;
    await el.updateComplete;
    el.shadowRoot
      .querySelector("[data-head]")
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    el.shadowRoot.querySelector(".zone-button").click();
    expect(el.hass.callService).not.toHaveBeenCalled();

    el.preview = false;
    el.hass = { ...el.hass, states: {} };
    await el.updateComplete;
    el.shadowRoot.querySelector(".map-button").click();
    expect(el.shadowRoot.querySelector(".zone-button").textContent).toContain("Unavailable");
    expect(el.hass.callService).not.toHaveBeenCalled();
  });

  it("shows a failed command and allows retry without changing the confirmed state", async () => {
    const el = mount();
    el.hass.callService.mockRejectedValueOnce(new Error("failed"));
    await el.updateComplete;
    const button = el.shadowRoot.querySelector(".map-button");
    button.click();
    await Promise.resolve();
    await el.updateComplete;
    expect(el.shadowRoot.querySelector('[role="status"]').textContent).toContain("command failed");
    expect(el.shadowRoot.querySelector("[data-water]")).toBeNull();
    expect(button.getAttribute("aria-disabled")).toBe("false");
  });

  it("survives an entity that is missing from hass", async () => {
    const el = mount();
    el.hass = { states: {}, callService: vi.fn() };
    await el.updateComplete;
    expect(el.shadowRoot.querySelector("svg")).not.toBeNull();
  });

  it("exposes the editor element name to Lovelace", () => {
    const ctor = customElements.get("visual-sprinkler-card") as any;
    expect(ctor.getConfigElement).toBeTypeOf("function");
  });
});
