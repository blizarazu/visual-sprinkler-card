// test/editor.test.ts
//
// Pins the editor's own contract: every panel edit emits exactly one
// `config-changed`, shaped `{ detail: { config } }`, the emitted config is a
// fresh object that never mutates the one the editor was given, a
// `plan-changed` from the canvas is forwarded 1:1, a config round-trips
// without losing or renaming fields, and a sprinkler can never be placed
// against an empty `activeZone` (see src/editor/canvas.ts's documented
// defect this file exists to close off).
import { describe, it, expect, vi } from "vitest";
import "../src/editor/editor";
import { parseConfig } from "../src/model/config";
import type { CardConfig } from "../src/types";
import { uploadImage } from "../src/ha/image-upload";

// `uploadImage` itself is HTTP plumbing, already covered by
// test/image-upload.test.ts — mocked here so the test below can pin the
// editor's own contract instead: one `config-changed`, carrying both
// `image` and `canvas`, per upload.
vi.mock("../src/ha/image-upload", () => ({
  uploadImage: vi.fn(),
}));

function baseConfig(): CardConfig {
  return parseConfig({
    type: "custom:visual-sprinkler-card",
    version: 1,
    image: "/api/image/serve/abc/original",
    canvas: { width: 525, height: 472 },
    zones: [
      { entity: "valve.demo_zone_1", name: "Bottom back", color: "#F9C74F" },
      { entity: "valve.demo_zone_2", name: "Top", color: "#F94144" },
    ],
    sprinklers: [
      {
        zone: "valve.demo_zone_1",
        x: 20,
        y: 8,
        radius: 21,
        arc: 90,
        heading: 135,
        type: "rotor",
        speed: 45,
        beam: 26,
        blur: 2.4,
      },
    ],
    drip_lines: [
      {
        zone: "valve.demo_zone_2",
        points: [
          [10, 10],
          [20, 20],
        ],
      },
    ],
  });
}

function mount(config: CardConfig) {
  const el = document.createElement("visual-sprinkler-card-editor") as any;
  el.setConfig(config);
  document.body.appendChild(el);
  return el;
}

function clickTab(el: any, label: string) {
  const tabs = Array.from(el.shadowRoot.querySelectorAll('[role="tab"]')) as HTMLElement[];
  const tab = tabs.find((t) => t.textContent?.trim() === label);
  expect(tab, `tab "${label}" not found`).not.toBeUndefined();
  tab!.click();
}

async function changeImage(el: any, loads = true) {
  const image = { naturalWidth: 640, naturalHeight: 480, onload: () => {}, onerror: () => {} };
  Object.defineProperty(image, "src", {
    set: () => queueMicrotask(() => (loads ? image.onload() : image.onerror())),
  });
  vi.spyOn(window, "Image").mockImplementationOnce(function () {
    return image as unknown as HTMLImageElement;
  });
  const input = el.shadowRoot.querySelector('input[name="image-url"]') as HTMLInputElement;
  input.value = "/api/image/serve/def/original";
  input.dispatchEvent(new Event("change", { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  await el.updateComplete;
  vi.mocked(window.Image).mockRestore();
}

describe("visual-sprinkler-card-editor", () => {
  it("editing a field in a panel emits exactly one config-changed, shaped { detail: { config } }", async () => {
    const el = mount(baseConfig());
    await el.updateComplete;
    const changed = vi.fn();
    el.addEventListener("config-changed", changed);

    await changeImage(el);

    expect(changed).toHaveBeenCalledTimes(1);
    const call = changed.mock.calls[0][0];
    expect(call.detail.config).toBeTruthy();
    expect(call.detail.config.image).toBe("/api/image/serve/def/original");
    expect(call.detail.config.canvas).toEqual({ width: 640, height: 480 });
  });

  it("never mutates the config object it was given", async () => {
    const original = baseConfig();
    const snapshot = JSON.parse(JSON.stringify(original));
    const el = mount(original);
    await el.updateComplete;
    const changed = vi.fn();
    el.addEventListener("config-changed", changed);

    await changeImage(el);

    expect(changed).toHaveBeenCalledTimes(1);
    const emitted = changed.mock.calls[0][0].detail.config;
    expect(emitted).not.toBe(original);
    expect(original).toEqual(snapshot);
  });

  it("keeps the previous image if a replacement URL cannot be loaded", async () => {
    const el = mount(baseConfig());
    await el.updateComplete;
    const changed = vi.fn();
    el.addEventListener("config-changed", changed);
    await changeImage(el, false);
    expect(changed).not.toHaveBeenCalled();
    expect(el.shadowRoot.querySelector(".vsc-error").textContent).toContain("could not be loaded");
  });

  it("forwards a plan-changed from the canvas as exactly one config-changed", async () => {
    const el = mount(baseConfig());
    await el.updateComplete;
    const changed = vi.fn();
    el.addEventListener("config-changed", changed);

    const canvas = el.shadowRoot.querySelector("visual-sprinkler-canvas") as HTMLElement;
    expect(canvas).not.toBeNull();
    const nextConfig = { ...baseConfig(), image: "/api/image/serve/xyz/original" };
    canvas.dispatchEvent(
      new CustomEvent("plan-changed", { detail: nextConfig, bubbles: true, composed: true }),
    );

    expect(changed).toHaveBeenCalledTimes(1);
    // plan-changed's detail is the new config raw, never re-validated — the
    // editor forwards it as-is, not a re-parsed copy.
    expect(changed.mock.calls[0][0].detail.config).toBe(nextConfig);
  });

  it("round-trips a config: an edit to one field leaves every other field intact", async () => {
    const original = { ...baseConfig(), grid_options: { columns: 6, rows: 4 }, visibility: [] };
    const el = mount(original);
    await el.updateComplete;
    const changed = vi.fn();
    el.addEventListener("config-changed", changed);

    clickTab(el, "Zones");
    await el.updateComplete;

    const nameInput = el.shadowRoot.querySelector('input[name="zone-name"]') as HTMLInputElement;
    expect(nameInput).not.toBeNull();
    nameInput.value = "Renamed zone";
    nameInput.dispatchEvent(new Event("change", { bubbles: true }));

    expect(changed).toHaveBeenCalledTimes(1);
    const emitted = changed.mock.calls[0][0].detail.config;

    expect(emitted.zones[0].name).toBe("Renamed zone");
    expect(emitted.zones[0].entity).toBe(original.zones[0].entity);
    expect(emitted.zones[0].color).toBe(original.zones[0].color);
    expect(emitted.zones[1]).toEqual(original.zones[1]);
    expect(emitted.image).toBe(original.image);
    expect(emitted.canvas).toEqual(original.canvas);
    expect(emitted.sprinklers).toEqual(original.sprinklers);
    expect(emitted.drip_lines).toEqual(original.drip_lines);
    expect(emitted.grid_options).toEqual(original.grid_options);
    expect(emitted.visibility).toEqual(original.visibility);
    expect(Object.keys(emitted).sort()).toEqual(Object.keys(original).sort());

    // The YAML this produces must reload in the visual editor without loss.
    el.setConfig(emitted);
    expect(el._config).toEqual(emitted);
  });

  it("defaults the active zone to the first declared zone, so a sprinkler tool is never armed with an empty zone", async () => {
    const el = mount(baseConfig());
    await el.updateComplete;
    clickTab(el, "Irrigation");
    await el.updateComplete;

    const canvas = el.shadowRoot.querySelector("visual-sprinkler-canvas") as any;
    expect(canvas.activeZone).toBe("valve.demo_zone_1");
    el.shadowRoot.querySelector('[data-tool="sprinkler"]').click();
    await el.updateComplete;
    expect(canvas.tool).toBe("sprinkler");

    // With no declared zones at all there is nothing to default to: the
    // placement tool must fall back to "select" rather than ever emit an
    // unresolvable `zone: ""`.
    const empty = parseConfig({
      type: "custom:visual-sprinkler-card",
      version: 1,
      image: "/api/image/serve/abc/original",
      canvas: { width: 525, height: 472 },
      zones: [],
      sprinklers: [],
      drip_lines: [],
    });
    const el2 = mount(empty);
    await el2.updateComplete;
    clickTab(el2, "Irrigation");
    await el2.updateComplete;

    const canvas2 = el2.shadowRoot.querySelector("visual-sprinkler-canvas") as any;
    expect(canvas2.activeZone).toBe("");
    expect(canvas2.tool).toBe("select");
  });

  it("places sprinklers and drip on the same simulated plan and keeps the selected line through a host echo", async () => {
    const el = mount(baseConfig());
    const changed = vi.fn((event: CustomEvent<{ config: CardConfig }>) => {
      el.setConfig(structuredClone(event.detail.config));
    });
    el.addEventListener("config-changed", changed);
    await el.updateComplete;
    clickTab(el, "Irrigation");
    const canvas = el.shadowRoot.querySelector("visual-sprinkler-canvas");
    const root = el.shadowRoot;
    const refresh = async () => {
      await el.updateComplete;
      await canvas.updateComplete;
    };
    await refresh();
    root.querySelector('[name="preview-toggle"]').click();
    root.querySelector('[data-tool="sprinkler"]').click();
    await refresh();

    const surface = canvas.shadowRoot.querySelector("svg");
    surface.getBoundingClientRect = () => ({ left: 0, top: 0, width: 525, height: 472 });
    const tap = (x: number, y: number) =>
      surface.dispatchEvent(
        Object.assign(new Event("pointerdown", { bubbles: true }), { clientX: x, clientY: y }),
      );
    tap(100, 150);
    await refresh();
    expect(canvas.shadowRoot.querySelectorAll("[data-water]")).toHaveLength(4);
    expect(el._config.sprinklers.at(-1)).toMatchObject({ zone: "valve.demo_zone_1", arc: 90 });
    expect(root.querySelector('[name="sprinkler-arc"]').value).toBe("90");

    root.querySelector('[data-tool="drip"]').click();
    await refresh();
    tap(250, 150);
    tap(300, 180);
    await refresh();
    canvas.shadowRoot.querySelector(".actions button").click();
    await refresh();
    const width = root.querySelector('[name="drip-width"]');
    width.value = "1.2";
    width.dispatchEvent(new Event("change"));
    await refresh();

    expect(changed).toHaveBeenCalledTimes(3);
    expect(el._config.drip_lines.at(-1)).toMatchObject({ zone: "valve.demo_zone_1", width: 1.2 });
    expect(canvas.selection).toEqual({ kind: "drip", index: 1 });
    expect(canvas.shadowRoot.querySelectorAll("[data-drip-flow]")).toHaveLength(2);
  });

  // docs/ARCHITECTURE.md §Data model and src/types.ts both document a
  // nameless zone falling back to the entity's Home Assistant friendly
  // name, not straight to its entity id.
  it("falls back to the entity's friendly name, not its entity id, for a zone with no explicit name", async () => {
    const config = parseConfig({
      type: "custom:visual-sprinkler-card",
      version: 1,
      image: "/api/image/serve/abc/original",
      canvas: { width: 525, height: 472 },
      zones: [{ entity: "valve.demo_zone_1", color: "#F9C74F" }],
      sprinklers: [],
    });
    const el = mount(config);
    el.hass = {
      states: {
        "valve.demo_zone_1": {
          entity_id: "valve.demo_zone_1",
          state: "closed",
          attributes: { friendly_name: "Back lawn" },
        },
      },
    };
    await el.updateComplete;

    clickTab(el, "Irrigation");
    await el.updateComplete;
    const option = el.shadowRoot.querySelector('select[name="active-zone"] option') as HTMLElement;
    expect(option.textContent?.trim()).toBe("Back lawn");

    clickTab(el, "Zones");
    await el.updateComplete;
    const nameInput = el.shadowRoot.querySelector('input[name="zone-name"]') as HTMLInputElement;
    expect(nameInput.placeholder).toBe("Back lawn");
  });

  // `_addZone` appends `{ entity: "" }`. If the user clicks "Add zone" twice
  // before filling in the first one's entity, that placeholder sits at
  // zones[0] while a perfectly usable zone sits at zones[1] — `_activeZone`
  // must skip past it rather than blindly reading `zones[0]` and arming
  // neither placement tool despite a real zone being available.
  it("arms the sprinkler tool on the first zone with a real entity, skipping an earlier still-empty placeholder", async () => {
    const empty = parseConfig({
      type: "custom:visual-sprinkler-card",
      version: 1,
      image: "/api/image/serve/abc/original",
      canvas: { width: 525, height: 472 },
      zones: [],
      sprinklers: [],
      drip_lines: [],
    });
    const el = mount(empty);
    await el.updateComplete;

    clickTab(el, "Zones");
    await el.updateComplete;
    const addZone = (
      Array.from(el.shadowRoot.querySelectorAll("button")) as HTMLButtonElement[]
    ).find((b) => b.textContent?.trim() === "Add zone")!;
    addZone.click(); // zones = [{ entity: "" }]
    await el.updateComplete;
    addZone.click(); // zones = [{ entity: "" }, { entity: "" }]
    await el.updateComplete;

    // Fill in the *second* placeholder's entity, leaving the first empty.
    const panels = el.shadowRoot.querySelectorAll(".vsc-zone-panel");
    expect(panels).toHaveLength(2);
    const secondPanel = panels[1];
    const picker = secondPanel.querySelector("ha-entity-picker") as
      | (HTMLElement & {
          value?: string;
        })
      | null;
    if (picker) {
      picker.dispatchEvent(
        new CustomEvent("value-changed", {
          detail: { value: "valve.demo_zone_2" },
          bubbles: true,
          composed: true,
        }),
      );
    } else {
      const input = secondPanel.querySelector('input[name="zone-entity"]') as HTMLInputElement;
      input.value = "valve.demo_zone_2";
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }
    await el.updateComplete;

    clickTab(el, "Irrigation");
    await el.updateComplete;
    const canvas = el.shadowRoot.querySelector("visual-sprinkler-canvas") as any;
    expect(canvas.activeZone).toBe("valve.demo_zone_2");
    el.shadowRoot.querySelector('[data-tool="sprinkler"]').click();
    await el.updateComplete;
    expect(canvas.tool).toBe("sprinkler");
  });

  // `_removeZone` filters `sprinklers`; without `_emit`'s reconciliation a
  // still-in-bounds-but-now-wrong index would silently point at a different
  // head. Three zones so removing the first shifts the third sprinkler down
  // into the array slot the selection's stale index still names.
  it("keeps a panel edit on the sprinkler the user actually selected after removing a zone shifts the array under it", async () => {
    const config = parseConfig({
      type: "custom:visual-sprinkler-card",
      version: 1,
      image: "/api/image/serve/abc/original",
      canvas: { width: 525, height: 472 },
      zones: [
        { entity: "valve.demo_zone_1", name: "First", color: "#F9C74F" },
        { entity: "valve.demo_zone_2", name: "Second", color: "#F94144" },
        { entity: "valve.demo_zone_3", name: "Third", color: "#4CC9F0" },
      ],
      sprinklers: [
        { zone: "valve.demo_zone_1", x: 10, y: 10, radius: 10, arc: 55 },
        { zone: "valve.demo_zone_2", x: 20, y: 20, radius: 10, arc: 99 },
        { zone: "valve.demo_zone_3", x: 30, y: 30, radius: 10, arc: 77 },
      ],
    });
    const el = mount(config);
    await el.updateComplete;

    // The user selects the second sprinkler — valve.demo_zone_2's, arc 99 —
    // exactly as the canvas itself would report via selection-changed.
    const canvas = el.shadowRoot.querySelector("visual-sprinkler-canvas") as HTMLElement;
    canvas.dispatchEvent(
      new CustomEvent("selection-changed", {
        detail: { kind: "sprinkler", index: 1 },
        bubbles: true,
        composed: true,
      }),
    );
    await el.updateComplete;

    // Removing the first zone filters out its own sprinkler; valve.demo_zone_3's
    // sprinkler slides down into index 1 — the selection's stored index.
    clickTab(el, "Zones");
    await el.updateComplete;
    const removeButtons = (
      Array.from(el.shadowRoot.querySelectorAll("button")) as HTMLButtonElement[]
    ).filter((b) => b.textContent?.trim() === "Remove zone");
    expect(removeButtons.length).toBe(3);
    removeButtons[0].click();
    await el.updateComplete;
    expect(el._config.sprinklers).toHaveLength(3);
    el.shadowRoot.querySelector(".vsc-confirm button").click();
    await el.updateComplete;
    expect(el._config.sprinklers).toHaveLength(2);

    clickTab(el, "Irrigation");
    await el.updateComplete;

    const arcInput = el.shadowRoot.querySelector('input[name="sprinkler-arc"]') as HTMLInputElement;
    expect(
      arcInput,
      "the panel must still show a selected head, not fall back to none",
    ).not.toBeNull();
    // Before the fix this reads "77" — valve.demo_zone_3's sprinkler, which slid
    // into the stale index — instead of the head the user actually picked.
    expect(arcInput.value).toBe("99");

    const changed = vi.fn();
    el.addEventListener("config-changed", changed);
    arcInput.value = "123";
    arcInput.dispatchEvent(new Event("change", { bubbles: true }));

    expect(changed).toHaveBeenCalledTimes(1);
    const emitted = changed.mock.calls[0][0].detail.config;
    const zone2 = emitted.sprinklers.find((s: { zone: string }) => s.zone === "valve.demo_zone_2");
    const zone3 = emitted.sprinklers.find((s: { zone: string }) => s.zone === "valve.demo_zone_3");
    expect(zone2.arc).toBe(123);
    expect(zone3.arc).toBe(77); // untouched — the edit did not land on the neighbour
  });

  it("keeps geometry attached to a legacy duplicate when removing one of its zones", async () => {
    const config = baseConfig();
    config.zones = [{ ...config.zones[0] }, ...config.zones];
    const el = mount(config);
    await el.updateComplete;
    clickTab(el, "Zones");
    await el.updateComplete;
    const changed = vi.fn();
    el.addEventListener("config-changed", changed);
    el.shadowRoot.querySelector(".vsc-zone-panel button.vsc-button").click();
    const emitted = changed.mock.calls[0][0].detail.config;
    expect(emitted.zones).toHaveLength(2);
    expect(emitted.sprinklers).toEqual(config.sprinklers);
  });

  // Nothing else exercises the ha-entity-picker branch even in principle.
  // Registered here (not at module scope) so no earlier test's
  // fallback-input assertions are affected by it existing.
  it("renders ha-entity-picker when the host registers it, and wires its value-changed", async () => {
    if (!customElements.get("ha-entity-picker")) {
      customElements.define("ha-entity-picker", class extends HTMLElement {});
    }
    const el = mount(baseConfig());
    await el.updateComplete;
    clickTab(el, "Zones");
    await el.updateComplete;

    const picker = el.shadowRoot.querySelector("ha-entity-picker") as HTMLElement & {
      value?: string;
    };
    expect(picker).not.toBeNull();
    expect(el.shadowRoot.querySelector('input[name="zone-entity"]')).toBeNull();
    expect(picker.value).toBe("valve.demo_zone_1");

    const changed = vi.fn();
    el.addEventListener("config-changed", changed);
    picker.dispatchEvent(
      new CustomEvent("value-changed", {
        detail: { value: "valve.zone_9" },
        bubbles: true,
        composed: true,
      }),
    );

    expect(changed).toHaveBeenCalledTimes(1);
    const emitted = changed.mock.calls[0][0].detail.config;
    expect(emitted.zones[0].entity).toBe("valve.zone_9");

    // Critical: `baseConfig()`'s only sprinkler is bound to `valve.demo_zone_1` —
    // exactly the entity just renamed. Unless `_updateZone` remaps every
    // `sprinklers[]`/`drip_lines[]` reference to the old entity, this config
    // is a sprinkler pointing at a zone that no longer exists, which
    // `parseConfig` (and so the Lovelace preview, and the editor's own
    // `setConfig` on reload) rejects outright.
    expect(emitted.sprinklers[0].zone).toBe("valve.zone_9");
    expect(() => parseConfig(emitted)).not.toThrow();
  });

  // The cascade above closes the orphan-reference path, but clearing the
  // entity picker (or its plain-text fallback) fires `onChange({ entity:
  // "" })` — and the same cascade would then faithfully rewrite every
  // sprinkler/drip line onto `zone: ""`, which parseConfig rejects as
  // "missing a valid 'zone' entity id". Clearing the field must be a
  // no-op, not a different way to reach an unloadable config.
  it('ignores an empty entity patch instead of orphaning sprinklers onto zone: ""', async () => {
    const el = mount(baseConfig());
    await el.updateComplete;
    clickTab(el, "Zones");
    await el.updateComplete;

    const changed = vi.fn();
    el.addEventListener("config-changed", changed);

    // Whichever entity field this host renders (ha-entity-picker may
    // already be registered by an earlier test in this file), clearing it
    // must behave the same way.
    const picker = el.shadowRoot.querySelector("ha-entity-picker") as
      (HTMLElement & { value?: string }) | null;
    if (picker) {
      picker.dispatchEvent(
        new CustomEvent("value-changed", {
          detail: { value: "" },
          bubbles: true,
          composed: true,
        }),
      );
    } else {
      const entityInput = el.shadowRoot.querySelector(
        'input[name="zone-entity"]',
      ) as HTMLInputElement;
      expect(entityInput).not.toBeNull();
      entityInput.value = "";
      entityInput.dispatchEvent(new Event("change", { bubbles: true }));
    }

    expect(changed).not.toHaveBeenCalled();
    expect(el._config.zones[0].entity).toBe("valve.demo_zone_1");
    expect(el._config.sprinklers[0].zone).toBe("valve.demo_zone_1");
    expect(() => parseConfig(el._config)).not.toThrow();
  });

  // test/image-upload.test.ts only exercises `uploadImage` in isolation —
  // nothing else drives the editor's own file input and asserts that
  // exactly one config-changed carries both `image` and `canvas`. That
  // invariant is `_handleImageFile`'s architectural centrepiece (its single
  // `_emit` call); without a test, a future edit splitting it into two
  // `_emit` calls would pass `pnpm test` cleanly.
  it("uploading a photo through the file input emits exactly one config-changed carrying both image and canvas", async () => {
    const mockedUpload = vi.mocked(uploadImage);
    mockedUpload.mockResolvedValueOnce("/api/image/serve/mock123/original");

    const globalWithBitmap = globalThis as { createImageBitmap?: unknown };
    const originalCreateImageBitmap = globalWithBitmap.createImageBitmap;
    globalWithBitmap.createImageBitmap = vi.fn().mockResolvedValue({
      width: 800,
      height: 600,
      close: () => {},
    });

    try {
      const el = mount(baseConfig());
      el.hass = { auth: { data: { access_token: "tok" } } };
      await el.updateComplete;
      const changed = vi.fn();
      el.addEventListener("config-changed", changed);

      const fileInput = el.shadowRoot.querySelector('input[name="image-file"]') as HTMLInputElement;
      expect(fileInput).not.toBeNull();
      const file = new File([new Uint8Array([1, 2, 3])], "garden.png", { type: "image/png" });
      Object.defineProperty(fileInput, "files", { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));

      // The upload is async (`_handleImageFile` isn't awaited by the change
      // handler); flush the microtask queue so it settles before asserting.
      await new Promise((resolve) => setTimeout(resolve, 0));
      await el.updateComplete;

      expect(mockedUpload).toHaveBeenCalledTimes(1);
      expect(changed).toHaveBeenCalledTimes(1);
      const config = changed.mock.calls[0][0].detail.config;
      expect(config.image).toBe("/api/image/serve/mock123/original");
      expect(config.canvas).toEqual({ width: 800, height: 600 });
    } finally {
      if (originalCreateImageBitmap === undefined) {
        delete globalWithBitmap.createImageBitmap;
      } else {
        globalWithBitmap.createImageBitmap = originalCreateImageBitmap;
      }
    }
  });

  // The absent-API case above (no `createImageBitmap` at all, the normal
  // jsdom situation) returns at `_readNaturalSize`'s `typeof` guard and
  // never enters its `try` — so its `catch` (a real browser's
  // `createImageBitmap` rejecting on a corrupt-but-`image/*` file) was
  // genuinely unexercised by any test. The photo is already sitting on the
  // Home Assistant server by that point, so this must still land the
  // upload — with the config's existing `canvas`, not the failed read.
  it("still commits the upload when createImageBitmap exists but rejects", async () => {
    const mockedUpload = vi.mocked(uploadImage);
    mockedUpload.mockResolvedValueOnce("/api/image/serve/mock123/original");

    const globalWithBitmap = globalThis as { createImageBitmap?: unknown };
    const originalCreateImageBitmap = globalWithBitmap.createImageBitmap;
    globalWithBitmap.createImageBitmap = vi.fn().mockRejectedValue(new Error("decode failed"));

    try {
      const original = baseConfig();
      const el = mount(original);
      el.hass = { auth: { data: { access_token: "tok" } } };
      await el.updateComplete;
      const changed = vi.fn();
      el.addEventListener("config-changed", changed);

      const fileInput = el.shadowRoot.querySelector('input[name="image-file"]') as HTMLInputElement;
      const file = new File([new Uint8Array([1, 2, 3])], "corrupt.png", { type: "image/png" });
      Object.defineProperty(fileInput, "files", { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));

      await new Promise((resolve) => setTimeout(resolve, 0));
      await el.updateComplete;

      expect(changed).toHaveBeenCalledTimes(1);
      const config = changed.mock.calls[0][0].detail.config;
      expect(config.image).toBe("/api/image/serve/mock123/original");
      expect(config.canvas).toEqual(original.canvas);
    } finally {
      if (originalCreateImageBitmap === undefined) {
        delete globalWithBitmap.createImageBitmap;
      } else {
        globalWithBitmap.createImageBitmap = originalCreateImageBitmap;
      }
    }
  });

  // Critical: canvas.ts's `_handleKeyDown` is bound on `document` (so the
  // canvas's shortcuts still work while focus sits in the editor's property
  // panel) and used to guard against typing in a field by checking
  // `ev.target.tagName`. The property panel's `<input>`s live in *this*
  // element's own shadow root, one boundary below the canvas — so a keydown
  // dispatched on one of them, once it bubbles (composed) up to the
  // `document` listener, is retargeted to this editor's own host element,
  // never to the `<input>` itself. The tagName guard could never match, so
  // Backspace fell through to "delete the selection" on every keystroke in
  // every property field.
  it("Backspace in a property field does not delete the selected sprinkler", async () => {
    const el = mount(baseConfig());
    await el.updateComplete;
    clickTab(el, "Irrigation");
    await el.updateComplete;

    const canvas = el.shadowRoot.querySelector("visual-sprinkler-canvas") as HTMLElement;
    canvas.dispatchEvent(
      new CustomEvent("selection-changed", {
        detail: { kind: "sprinkler", index: 0 },
        bubbles: true,
        composed: true,
      }),
    );
    await el.updateComplete;

    const arcInput = el.shadowRoot.querySelector('input[name="sprinkler-arc"]') as HTMLInputElement;
    expect(arcInput).not.toBeNull();
    arcInput.focus();

    const changed = vi.fn();
    el.addEventListener("config-changed", changed);

    arcInput.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Backspace", bubbles: true, composed: true }),
    );

    expect(changed).not.toHaveBeenCalled();
    expect(el._config.sprinklers).toHaveLength(1);
  });

  // Clearing a numeric field fires `change` with an empty string, and
  // `Number("")` is `0` — silently committing an arc/speed/beam of zero,
  // which render/animation.ts turns into a divide-by-zero ("Infinitys" in
  // the emitted CSS, dropped by the browser) or, for arc, invisible water.
  it("clearing a numeric property field does not commit a zero", async () => {
    const el = mount(baseConfig());
    await el.updateComplete;
    clickTab(el, "Irrigation");
    await el.updateComplete;

    const canvas = el.shadowRoot.querySelector("visual-sprinkler-canvas") as HTMLElement;
    canvas.dispatchEvent(
      new CustomEvent("selection-changed", {
        detail: { kind: "sprinkler", index: 0 },
        bubbles: true,
        composed: true,
      }),
    );
    await el.updateComplete;

    const arcInput = el.shadowRoot.querySelector('input[name="sprinkler-arc"]') as HTMLInputElement;
    expect(arcInput).not.toBeNull();

    const changed = vi.fn();
    el.addEventListener("config-changed", changed);

    arcInput.value = "";
    arcInput.dispatchEvent(new Event("change", { bubbles: true }));

    expect(changed).not.toHaveBeenCalled();
    expect(el._config.sprinklers[0].arc).toBe(90);
  });
});
