import { mdiSprinklerVariant, mdiVectorPolyline } from "@mdi/js";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { live } from "lit/directives/live.js";
import type { HomeAssistant } from "custom-card-helpers";
import { messages } from "../i18n";
import { normalizeAngle } from "../model/geometry";
import { DEFAULT_GARDEN_IMAGE, DRIP_WIDTH, parseConfig, ZONE_PALETTE } from "../model/config";
import { buttonIcon } from "../render/icons";
import { uploadImage } from "../ha/image-upload";
import type { Canvas, CardConfig, Point, SprinklerConfig, ZoneConfig } from "../types";
import "./canvas";
import type { Selection, Tool, VisualSprinklerCanvas } from "./canvas";
import {
  renderDripWidth,
  renderSprinklerPanel,
  renderSweepFields,
  renderZonePanel,
  zoneFallbackName,
  ZONE_ENTITY_DOMAINS,
} from "./panels";

const TABS = [
  { id: "image", english: "Image", spanish: "Imagen" },
  { id: "zones", english: "Zones", spanish: "Zonas" },
  { id: "irrigation", english: "Irrigation", spanish: "Riego" },
] as const;

type TabId = (typeof TABS)[number]["id"];
type Placement = Exclude<Tool, "calibrate">;

function reindexSurvivor<T>(index: number, previous: T[], next: T[]): number | null {
  if (next.length >= previous.length) {
    return index < next.length ? index : null;
  }
  const survivor = next.indexOf(previous[index]);
  return survivor >= 0 ? survivor : null;
}

function naturalSize(url: string): Promise<Canvas> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (image.naturalWidth > 0 && image.naturalHeight > 0) {
        resolve({ width: image.naturalWidth, height: image.naturalHeight });
      } else {
        reject(new Error("Invalid image dimensions"));
      }
    };
    image.onerror = () => reject(new Error("Image could not be loaded"));
    image.src = url;
  });
}

@customElement("visual-sprinkler-card-editor")
export class VisualSprinklerCardEditor extends LitElement {
  static styles = css`
    :host {
      display: block;
      color: var(--primary-text-color, #182422);
      font-family: var(--paper-font-body1_-_font-family, system-ui, sans-serif);
    }
    .vsc-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 2px;
      border-bottom: 1px solid var(--divider-color, #dce4df);
      margin-bottom: 12px;
    }
    .vsc-tabs button {
      background: none;
      border: 0;
      border-bottom: 2px solid transparent;
      border-radius: 0;
      padding: 8px;
    }
    .vsc-tabs button[aria-selected="true"] {
      color: var(--primary-color, #007597);
      border-bottom-color: currentColor;
    }
    .vsc-body {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .vsc-canvas-pane {
      flex: 2 1 320px;
      min-width: min(100%, 240px);
    }
    visual-sprinkler-canvas {
      margin-inline: auto;
    }
    .vsc-panel-pane {
      flex: 1 1 250px;
      min-width: min(100%, 200px);
    }
    .vsc-panel,
    .vsc-panel-list,
    .vsc-fields {
      display: grid;
      gap: 10px;
    }
    .vsc-fields {
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 120px), 1fr));
    }
    .vsc-zone-panel,
    .vsc-confirm {
      border: 1px solid var(--divider-color, #dce4df);
      border-radius: 8px;
      padding: 10px;
    }
    .vsc-tools {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .vsc-tools button {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .vsc-tools button[aria-pressed="true"] {
      border-color: var(--primary-color, #007597);
      color: var(--primary-color, #007597);
    }
    .vsc-zone-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .vsc-zone-toggle {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: none;
      border: 0;
      text-align: start;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .vsc-zone-color {
      flex: 0 0 10px;
      height: 10px;
      border: 1px solid var(--divider-color, #909995);
      border-radius: 50%;
    }
    .vsc-zone-panel [hidden] {
      display: none;
    }
    .vsc-field {
      display: grid;
      gap: 4px;
      font-size: 0.9em;
      min-width: 0;
    }
    input:not([type="checkbox"], [type="color"], [type="file"]),
    select {
      box-sizing: border-box;
      min-height: 38px;
      width: 100%;
      padding: 6px 8px;
      border: 1px solid var(--divider-color, #b5c0b8);
      border-radius: 6px;
      background: var(--card-background-color, #fff);
      color: inherit;
      font: inherit;
    }
    button {
      cursor: pointer;
      color: inherit;
      font: inherit;
      min-height: 38px;
    }
    .vsc-button {
      justify-self: start;
      border: 1px solid var(--divider-color, #b5c0b8);
      background: var(--secondary-background-color, #edf1ee);
      padding: 6px 12px;
      border-radius: 8px;
    }
    .vsc-swatches {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .vsc-swatch {
      width: 26px;
      height: 26px;
      min-height: 0;
      border-radius: 50%;
      border: 1px solid #0005;
      padding: 0;
    }
    .vsc-swatch[aria-pressed="true"] {
      outline: 2px solid currentColor;
      outline-offset: 2px;
    }
    .vsc-hint,
    .vsc-error {
      margin: 0;
      font-size: 0.9em;
      color: var(--secondary-text-color, #465658);
    }
    .vsc-error {
      color: var(--error-color, #b3261e);
    }
    .vsc-dropzone {
      border: 2px dashed var(--divider-color, #b5c0b8);
      padding: 12px;
      border-radius: 8px;
    }
    .vsc-dropzone.active {
      border-color: var(--primary-color, #007597);
    }
    .vsc-preview {
      display: grid;
      gap: 8px;
      margin-top: 8px;
    }
    .vsc-check {
      display: flex;
      align-items: center;
      gap: 6px;
      min-height: 34px;
    }
    details > summary {
      cursor: pointer;
      padding-block: 6px;
    }
    ::file-selector-button {
      font: inherit;
    }
  `;

  @property({ attribute: false })
  hass?: HomeAssistant;

  @state() private _config?: CardConfig;
  @state() private _tab: TabId = "image";
  @state() private _selection: Selection = null;
  @state() private _preview = false;
  @state() private _previewZone = "";
  @state() private _coverage = false;
  @state() private _nextDripWidth: number = DRIP_WIDTH.default;
  @state() private _nextSweep = { arc: 90, heading: 45 };
  @state() private _placement: Placement = "select";
  @state() private _previewSelected = true;
  @state() private _expandedZone?: number;
  @state() private _activeZoneEntity = "";
  @state() private _zoneDrafts: ZoneConfig[] = [];
  @state() private _zoneError?: "duplicate" | "invalid";
  @state() private _removal?: ZoneConfig;
  @state() private _imageBusy = false;
  @state() private _imageMessage = "";
  @state() private _dragOver = false;
  @state() private _scalePoints?: Point[];
  @state() private _scaleDistance = 0;

  setConfig(config: unknown): void {
    // Lovelace may send back a cloned copy of the change we just emitted.
    if (
      this._config &&
      (config === this._config || JSON.stringify(config) === JSON.stringify(this._config))
    ) {
      return;
    }
    this._config = parseConfig(config);
    this._selection = null;
    this._expandedZone = undefined;
    this._removal = undefined;
    this._scalePoints = undefined;
  }

  private get _activeZone(): string {
    const zones = this._config?.zones ?? [];
    return (
      zones.find((zone) => zone.entity === this._activeZoneEntity)?.entity ?? zones[0]?.entity ?? ""
    );
  }

  private get _tool(): Tool {
    if (this._tab === "image" && this._scalePoints) {
      return "calibrate";
    }
    return this._tab === "irrigation" && this._activeZone ? this._placement : "select";
  }

  private _togglePlacement(tool: Placement): void {
    this._placement = this._placement === tool ? "select" : tool;
    this._selection = null;
  }

  private _handleShortcuts(event: KeyboardEvent): void {
    if (this._tab !== "irrigation") {
      return;
    }
    const target = event.composedPath()[0];
    if (
      target instanceof HTMLElement &&
      (target.matches("input, select, textarea, button, summary") || target.isContentEditable)
    ) {
      return;
    }
    this.renderRoot
      .querySelector<VisualSprinklerCanvas>("visual-sprinkler-canvas")
      ?.handleShortcuts(event);
  }

  private _emit(config: CardConfig): void {
    const selection = this._selection;
    if (selection && this._config) {
      const key = selection.kind === "sprinkler" ? "sprinklers" : "drip_lines";
      const index =
        key === "sprinklers"
          ? reindexSurvivor(selection.index, this._config.sprinklers, config.sprinklers)
          : reindexSurvivor(selection.index, this._config.drip_lines, config.drip_lines);
      this._selection = index === null ? null : { kind: selection.kind, index };
    }
    this._config = config;
    this.dispatchEvent(
      new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }),
    );
  }

  private _handlePlanChanged(ev: CustomEvent<CardConfig>): void {
    this._emit(ev.detail);
  }

  private _handleSelectionChanged(ev: CustomEvent<Selection>): void {
    this._selection = ev.detail;
  }

  private async _setImage(raw: string): Promise<void> {
    const value = raw.trim();
    const original = this._config?.image;
    if (!original || this._imageBusy || value === original) {
      return;
    }
    const t = messages(this.hass);
    this._imageMessage = "";
    if (!value) {
      this._imageMessage = t("Enter an image URL.", "Introduce la URL de una imagen.");
      return;
    }
    this._imageBusy = true;
    try {
      const canvas = await naturalSize(value);
      if (this._config?.image === original) {
        this._commitImage(value, canvas);
      }
    } catch {
      this._imageMessage = t(
        "The image could not be loaded. Check the URL.",
        "No se pudo cargar la imagen. Comprueba la URL.",
      );
    } finally {
      this._imageBusy = false;
    }
  }

  private async _handleImageFile(file: File): Promise<void> {
    const original = this._config?.image;
    if (!original || this._imageBusy) {
      return;
    }
    const t = messages(this.hass);
    this._imageMessage = "";
    if (!this.hass) {
      this._imageMessage = t(
        "Connect to Home Assistant to upload a photo.",
        "Conéctate a Home Assistant para subir una foto.",
      );
      return;
    }
    if (
      !["image/jpeg", "image/png", "image/gif"].includes(file.type) ||
      file.size > 10 * 1024 * 1024
    ) {
      this._imageMessage = t(
        "Choose a JPEG, PNG or GIF under 10 MB.",
        "Elige un JPEG, PNG o GIF de menos de 10 MB.",
      );
      return;
    }
    this._imageBusy = true;
    try {
      const image = await uploadImage(this.hass, file);
      let canvas: Canvas | undefined;
      try {
        if (typeof createImageBitmap === "function") {
          const bitmap = await createImageBitmap(file);
          canvas = { width: bitmap.width, height: bitmap.height };
          bitmap.close();
        } else {
          canvas = await naturalSize(image);
        }
      } catch {
        this._imageMessage = t(
          "The photo was uploaded and the previous dimensions were kept.",
          "La foto se subió y se conservaron las dimensiones anteriores.",
        );
      }
      if (this._config?.image === original) {
        this._commitImage(image, canvas ?? this._config.canvas);
      }
    } catch (error) {
      this._imageMessage =
        t("Photo upload failed.", "No se pudo subir la foto.") +
        (error instanceof Error ? " " + error.message : "");
    } finally {
      this._imageBusy = false;
    }
  }

  private _commitImage(image: string, canvas: Canvas): void {
    const config = { ...this._config!, image, canvas };
    delete config.image_width_m;
    this._scalePoints = undefined;
    this._emit(config);
  }

  private _recordScalePoint(event: CustomEvent<Point>): void {
    if (this._scalePoints) {
      this._scalePoints =
        this._scalePoints.length < 2 ? [...this._scalePoints, event.detail] : [event.detail];
    }
  }

  private _calibratedWidth({ width, height }: Canvas): number | undefined {
    if (this._scalePoints?.length !== 2 || !(this._scaleDistance > 0)) {
      return undefined;
    }
    const [[x1, y1], [x2, y2]] = this._scalePoints;
    const fraction = Math.hypot(x1 - x2, ((y1 - y2) * height) / width) / 100;
    const measuredWidth = this._scaleDistance / fraction;
    return fraction >= 0.001 && Number.isFinite(measuredWidth) ? measuredWidth : undefined;
  }

  private _addZone(): void {
    const count = (this._config?.zones.length ?? 0) + this._zoneDrafts.length;
    this._expandedZone = count;
    this._zoneDrafts = [
      ...this._zoneDrafts,
      {
        entity: "",
        color: ZONE_PALETTE[count % ZONE_PALETTE.length],
      },
    ];
  }

  private _updateZone(zone: ZoneConfig, patch: Partial<ZoneConfig>, index: number): void {
    const config = this._config!;
    const entity = patch.entity?.trim() ?? zone.entity;
    this._zoneError = undefined;
    if (patch.entity !== undefined) {
      if (!entity) {
        this.requestUpdate();
        return;
      }
      if (
        !ZONE_ENTITY_DOMAINS.includes(entity.split(".")[0]) ||
        !/^[a-z_]+\.[a-z0-9_]+$/.test(entity)
      ) {
        this._zoneError = "invalid";
        return;
      }
      if (entity !== zone.entity && config.zones.some((item) => item.entity === entity)) {
        this._zoneError = "duplicate";
        return;
      }
    }

    const updated = { ...zone, ...patch, entity };
    if (!zone.entity) {
      const draftIndex = index - config.zones.length;
      if (entity) {
        this._zoneDrafts = this._zoneDrafts.filter((_, i) => i !== draftIndex);
        this._expandedZone = config.zones.length;
        this._emit({ ...config, zones: [...config.zones, updated] });
      } else {
        this._zoneDrafts = this._zoneDrafts.map((item, i) => (i === draftIndex ? updated : item));
      }
      return;
    }

    const zones = config.zones.map((item, i) => (i === index ? updated : item));
    const shouldRebind =
      entity !== zone.entity && !zones.some((item) => item.entity === zone.entity);
    if (shouldRebind) {
      if (this._activeZoneEntity === zone.entity) {
        this._activeZoneEntity = entity;
      }
      if (this._previewZone === zone.entity) {
        this._previewZone = entity;
      }
    }
    this._emit({
      ...config,
      zones,
      sprinklers: shouldRebind
        ? config.sprinklers.map((head) =>
            head.zone === zone.entity ? { ...head, zone: entity } : head,
          )
        : config.sprinklers,
      drip_lines: shouldRebind
        ? config.drip_lines.map((line) =>
            line.zone === zone.entity ? { ...line, zone: entity } : line,
          )
        : config.drip_lines,
    });
  }

  private _collapseRemovedZone(index: number): void {
    if (this._expandedZone === index) {
      this._expandedZone = undefined;
    } else if (this._expandedZone !== undefined && this._expandedZone > index) {
      this._expandedZone--;
    }
  }

  private _removeZone(zone: ZoneConfig, index: number): void {
    const config = this._config!;
    this._zoneError = undefined;
    if (!zone.entity) {
      this._collapseRemovedZone(index);
      this._zoneDrafts = this._zoneDrafts.filter((_, i) => i !== index - config.zones.length);
      return;
    }
    const zones = config.zones.filter((_, i) => i !== index);
    const stillUsed = zones.some((item) => item.entity === zone.entity);
    const sprinklers = stillUsed
      ? config.sprinklers
      : config.sprinklers.filter((head) => head.zone !== zone.entity);
    const dripLines = stillUsed
      ? config.drip_lines
      : config.drip_lines.filter((line) => line.zone !== zone.entity);
    const removesGeometry =
      sprinklers.length !== config.sprinklers.length ||
      dripLines.length !== config.drip_lines.length;
    if (removesGeometry && this._removal !== zone) {
      this._removal = zone;
      return;
    }
    this._removal = undefined;
    this._collapseRemovedZone(index);
    if (!stillUsed && this._previewZone === zone.entity) {
      this._previewZone = "";
    }
    this._emit({ ...config, zones, sprinklers, drip_lines: dripLines });
  }

  private _updateSprinkler(index: number, patch: Partial<SprinklerConfig>): void {
    const config = this._config!;
    if (patch.heading !== undefined) {
      patch = { ...patch, heading: normalizeAngle(patch.heading) };
    }
    this._emit({
      ...config,
      sprinklers: config.sprinklers.map((head, i) => (i === index ? { ...head, ...patch } : head)),
    });
  }

  private _zoneOptions(config: CardConfig, selected: string) {
    const zones = [...new Map(config.zones.map((zone) => [zone.entity, zone])).values()];
    return zones.map(
      (zone) =>
        html`<option value=${zone.entity} .selected=${zone.entity === selected}>
          ${zone.name?.trim() || zoneFallbackName(zone.entity, this.hass)}
        </option>`,
    );
  }

  private _renderImage(config: CardConfig) {
    const t = messages(this.hass);
    const width = this._calibratedWidth(config.canvas);
    const themes = new Set(Object.keys(this.hass?.themes?.themes ?? {}));
    if (config.theme) themes.add(config.theme);
    return html`
      <div class="vsc-panel">
        <label class="vsc-field">
          ${t("Image URL", "URL de la imagen")}
          <input
            type="text"
            name="image-url"
            .value=${live(config.image === DEFAULT_GARDEN_IMAGE ? "" : config.image)}
            placeholder="/local/garden.jpg"
            ?disabled=${this._imageBusy}
            @change=${(ev: Event) => void this._setImage((ev.target as HTMLInputElement).value)}
          />
        </label>
        <div
          class=${this._dragOver ? "vsc-dropzone active" : "vsc-dropzone"}
          @dragover=${(ev: DragEvent) => {
            ev.preventDefault();
            this._dragOver = true;
          }}
          @dragleave=${() => {
            this._dragOver = false;
          }}
          @drop=${(ev: DragEvent) => {
            ev.preventDefault();
            this._dragOver = false;
            const file = ev.dataTransfer?.files[0];
            if (file) void this._handleImageFile(file);
          }}
        >
          <label class="vsc-field">
            ${t("Upload a garden photo (JPEG, PNG or GIF)", "Subir una foto del jardín (JPEG, PNG o GIF)")}
            <input
              type="file"
              name="image-file"
              accept="image/jpeg,image/png,image/gif"
              ?disabled=${this._imageBusy}
              @change=${(ev: Event) => {
                const input = ev.target as HTMLInputElement;
                const file = input.files?.[0];
                input.value = "";
                if (file) void this._handleImageFile(file);
              }}
            />
          </label>
        </div>
        <label class="vsc-field">
          ${t("Card theme", "Tema de la tarjeta")}
          <select
            name="theme"
            @change=${(ev: Event) => {
              const theme = (ev.target as HTMLSelectElement).value;
              const next = { ...config };
              if (theme) next.theme = theme;
              else delete next.theme;
              this._emit(next);
            }}
          >
            <option value="" .selected=${!config.theme}>
              ${t("Follow dashboard", "Usar el tema del panel")}
            </option>
            ${[...themes].sort().map((theme) => html`<option value=${theme} .selected=${theme === config.theme}>${theme}</option>`)}
          </select>
        </label>
        <label class="vsc-check">
          <input
            type="checkbox"
            name="show-coverage-button"
            .checked=${config.show_coverage_button === true}
            @change=${(ev: Event) => this._emit({ ...config, show_coverage_button: (ev.target as HTMLInputElement).checked })}
          />
          ${t("Show the watering area button", "Mostrar el botón de área de riego")}
        </label>
        <label class="vsc-check">
          <input
            type="checkbox"
            name="show-coverage"
            .checked=${config.show_coverage === true}
            @change=${(ev: Event) => this._emit({ ...config, show_coverage: (ev.target as HTMLInputElement).checked })}
          />
          ${t("Show watering areas by default", "Mostrar las áreas de riego por defecto")}
        </label>
        ${this._imageBusy ? html`<p class="vsc-hint" role="status">${t("Loading image…", "Cargando imagen…")}</p>` : nothing}
        ${this._imageMessage ? html`<p class="vsc-error" role="status">${this._imageMessage}</p>` : nothing}
        ${
          config.image === DEFAULT_GARDEN_IMAGE
            ? nothing
            : this._scalePoints
              ? html`
                  <p class="vsc-hint">
                    ${t(
                      "Mark two points of known distance on a top-down photo or scale plan.",
                      "Marca dos puntos de distancia conocida en una foto cenital o un plano a escala.",
                    )}
                  </p>
                  <label class="vsc-field">
                    ${t("Distance between points (m)", "Distancia entre los puntos (m)")}
                    <input
                      name="scale-distance"
                      type="number"
                      min="0.01"
                      step="any"
                      .value=${this._scaleDistance ? String(this._scaleDistance) : ""}
                      @input=${(event: Event) => {
                        this._scaleDistance = (event.target as HTMLInputElement).valueAsNumber;
                      }}
                    />
                  </label>
                  <div>
                    <button
                      type="button"
                      class="vsc-button"
                      ?disabled=${!width}
                      @click=${() => {
                        if (width && this._config)
                          this._emit({ ...this._config, image_width_m: width });
                        this._scalePoints = undefined;
                      }}
                    >
                      ${t("Save scale", "Guardar escala")}
                    </button>
                    <button
                      type="button"
                      class="vsc-button"
                      @click=${() => {
                        this._scalePoints = undefined;
                      }}
                    >
                      ${t("Cancel", "Cancelar")}
                    </button>
                  </div>
                `
              : html`
                  <div>
                    <button
                      type="button"
                      class="vsc-button"
                      @click=${() => {
                        this._scalePoints = [];
                        this._scaleDistance = 0;
                        this._preview = false;
                      }}
                    >
                      ${t("Calibrate scale", "Calibrar escala")}
                    </button>
                    ${
                      config.image_width_m
                        ? html`
                            <button
                              type="button"
                              class="vsc-button"
                              @click=${() => {
                                const unscaled = { ...config };
                                delete unscaled.image_width_m;
                                this._emit(unscaled);
                              }}
                            >
                              ${t("Remove scale", "Quitar escala")}
                            </button>
                          `
                        : nothing
                    }
                  </div>
                `
        }
      </div>
    `;
  }

  private _renderZones(config: CardConfig) {
    const t = messages(this.hass);
    const zones = [...config.zones, ...this._zoneDrafts];
    return html`
      <div class="vsc-panel-list">
        <label class="vsc-check"
          ><input
            type="checkbox"
            .checked=${config.show_legend !== false}
            @change=${(ev: Event) => this._emit({ ...config, show_legend: (ev.target as HTMLInputElement).checked })}
          />
          ${t("Show zone legend on dashboard", "Mostrar la leyenda de zonas en el panel")}
        </label>
        ${
          this._zoneError
            ? html`<p class="vsc-error" role="alert">
                ${
                  this._zoneError === "duplicate"
                    ? t(
                        "This entity already belongs to a zone.",
                        "Esta entidad ya está asignada a una zona.",
                      )
                    : t(
                        "Choose a valve, switch or input boolean.",
                        "Selecciona una válvula, un interruptor o un booleano de entrada.",
                      )
                }
              </p>`
            : nothing
        }
        ${zones.map(
          (zone, index) => html`
            ${renderZonePanel(
              zone,
              this.hass,
              (patch) => this._updateZone(zone, patch, index),
              () => this._removeZone(zone, index),
              config.zones.filter((item) => item.entity !== zone.entity).map((item) => item.entity),
              this._expandedZone === index,
              () => {
                this._expandedZone = this._expandedZone === index ? undefined : index;
              },
            )}
            ${
              this._removal === zone
                ? html`
                    <div class="vsc-panel vsc-confirm">
                      <p class="vsc-hint" role="status">
                        ${t(
                          `This will remove ${config.sprinklers.filter((head) => head.zone === zone.entity).length} sprinkler(s) and ${config.drip_lines.filter((line) => line.zone === zone.entity).length} drip line(s).`,
                          `Se quitarán ${config.sprinklers.filter((head) => head.zone === zone.entity).length} aspersor(es) y ${config.drip_lines.filter((line) => line.zone === zone.entity).length} tramo(s) de goteo.`,
                        )}
                      </p>
                      <div>
                        <button
                          type="button"
                          class="vsc-button"
                          @click=${() => this._removeZone(zone, index)}
                        >
                          ${t("Confirm removal", "Confirmar borrado")}
                        </button>
                        <button
                          type="button"
                          class="vsc-button"
                          @click=${() => {
                            this._removal = undefined;
                          }}
                        >
                          ${t("Cancel", "Cancelar")}
                        </button>
                      </div>
                    </div>
                  `
                : nothing
            }
          `,
        )}
        <button type="button" class="vsc-button" @click=${this._addZone}>
          ${t("Add zone", "Añadir zona")}
        </button>
      </div>
    `;
  }

  private _renderIrrigation(config: CardConfig) {
    const t = messages(this.hass);
    if (!this._activeZone) {
      return html`<div class="vsc-panel">
        <p class="vsc-hint">
          ${t("Add a zone with a Home Assistant entity first.", "Añade primero una zona vinculada a Home Assistant.")}
        </p>
        <button
          type="button"
          class="vsc-button"
          @click=${() => {
            this._tab = "zones";
          }}
        >
          ${t("Configure zones", "Configurar zonas")}
        </button>
      </div>`;
    }
    const selection = this._selection;
    const sprinkler =
      selection?.kind === "sprinkler" ? config.sprinklers[selection.index] : undefined;
    const drip = selection?.kind === "drip" ? config.drip_lines[selection.index] : undefined;
    const entity = (sprinkler ?? drip)?.zone;
    const zone = config.zones.find((item) => item.entity === entity);
    const tools = [
      ["sprinkler", t("Add sprinkler", "Añadir aspersor"), mdiSprinklerVariant],
      ["drip", t("Draw drip line", "Dibujar tramo de goteo"), mdiVectorPolyline],
    ] as const;
    return html`
      <div class="vsc-panel">
        <label class="vsc-field">
          ${t("Zone for new elements", "Zona para los elementos nuevos")}
          <select
            name="active-zone"
            @change=${(ev: Event) => {
              this._activeZoneEntity = (ev.target as HTMLSelectElement).value;
            }}
          >
            ${this._zoneOptions(config, this._activeZone)}
          </select>
        </label>
        <div class="vsc-tools" role="group" aria-label=${t("Plan tools", "Herramientas del plano")}>
          ${tools.map(
            ([tool, label, icon]) => html`
              <button
                type="button"
                class="vsc-button"
                data-tool=${tool}
                aria-pressed=${String(this._placement === tool)}
                @click=${() => this._togglePlacement(tool)}
              >
                ${buttonIcon(icon)} ${label}
              </button>
            `,
          )}
        </div>
        <p class="vsc-hint">
          ${
            this._placement === "sprinkler"
              ? t(
                  "Tap an empty area to place a sprinkler.",
                  "Toca un espacio libre para colocar un aspersor.",
                )
              : this._placement === "drip"
                ? t(
                    "Tap along the tubing, then choose Finish line.",
                    "Toca el recorrido del tubo y elige Terminar tramo.",
                  )
                : t(
                    "Select a sprinkler or drip line to edit it.",
                    "Selecciona un aspersor o un tramo de goteo para editarlo.",
                  )
          }
        </p>
        ${
          this._placement === "sprinkler" && !sprinkler
            ? html`<details>
                <summary>${t("New sprinkler sweep", "Giro del nuevo aspersor")}</summary>
                <div class="vsc-fields">
                  ${renderSweepFields(this._nextSweep, (sweep) => (this._nextSweep = sweep), t)}
                </div>
              </details>`
            : nothing
        }
        ${
          this._placement === "drip" && !drip
            ? renderDripWidth(this._nextDripWidth, (width) => (this._nextDripWidth = width), t)
            : nothing
        }
        ${
          selection && entity
            ? html`<section class="vsc-panel" aria-label=${t("Selection", "Selección")}>
                <strong>
                  ${sprinkler ? t("Sprinkler", "Aspersor") : t("Drip line", "Tramo de goteo")} ·
                  ${zone?.name || zoneFallbackName(entity, this.hass)}
                </strong>
                ${
                  sprinkler
                    ? html`
                        <label class="vsc-check">
                          <input
                            type="checkbox"
                            name="preview-head"
                            .checked=${this._previewSelected}
                            @change=${(ev: Event) => {
                              this._previewSelected = (ev.target as HTMLInputElement).checked;
                            }}
                          />
                          ${t("Preview this sprinkler", "Previsualizar este aspersor")}
                        </label>
                        ${renderSprinklerPanel(sprinkler, (patch) => this._updateSprinkler(selection.index, patch), t, config.image_width_m)}
                      `
                    : drip
                      ? renderDripWidth(
                          drip.width,
                          (width) => {
                            this._emit({
                              ...config,
                              drip_lines: config.drip_lines.map((line, i) =>
                                i === selection.index ? { ...line, width } : line,
                              ),
                            });
                          },
                          t,
                        )
                      : nothing
                }
              </section>`
            : nothing
        }
      </div>
    `;
  }

  protected render() {
    const config = this._config;
    if (!config) return nothing;
    const t = messages(this.hass);
    return html`
      <div class="vsc-tabs" role="tablist" aria-label=${t("Plan editor", "Editor del plano")}>
        ${TABS.map(
          (tab, index) => html`
            <button
              type="button"
              role="tab"
              id=${"tab-" + tab.id}
              aria-controls="edit-panel"
              tabindex=${this._tab === tab.id ? 0 : -1}
              aria-selected=${String(this._tab === tab.id)}
              @click=${() => {
                this._tab = tab.id;
              }}
              @keydown=${(event: KeyboardEvent) => {
                const destinations = {
                  ArrowRight: (index + 1) % TABS.length,
                  ArrowLeft: (index + TABS.length - 1) % TABS.length,
                  Home: 0,
                  End: TABS.length - 1,
                };
                const destination = destinations[event.key as keyof typeof destinations];
                if (destination === undefined) return;
                event.preventDefault();
                this._tab = TABS[destination].id;
                this.renderRoot.querySelector<HTMLElement>("#tab-" + this._tab)?.focus();
              }}
            >
              ${t(tab.english, tab.spanish)}
            </button>
          `,
        )}
      </div>
      <div class="vsc-body" @keydown=${this._handleShortcuts}>
        <div class="vsc-canvas-pane">
          <visual-sprinkler-canvas
            style="width: min(100%, ${(65 * config.canvas.width) / config.canvas.height}vh)"
            .editable=${this._tab === "irrigation"}
            .config=${config}
            .tool=${this._tool}
            .activeZone=${this._activeZone}
            .dripWidth=${this._nextDripWidth}
            .newSweep=${this._nextSweep}
            .previewSelected=${this._previewSelected}
            .selection=${this._tab === "irrigation" ? this._selection : null}
            .preview=${this._preview}
            .previewZone=${this._previewZone}
            .coverage=${this._coverage}
            .t=${t}
            .measuring=${this._scalePoints ?? []}
            @scale-point=${this._recordScalePoint}
            @plan-changed=${this._handlePlanChanged}
            @selection-changed=${this._handleSelectionChanged}
          >
          </visual-sprinkler-canvas>
          <div class="vsc-preview">
            <label class="vsc-check"
              ><input
                type="checkbox"
                name="preview-toggle"
                .checked=${this._preview}
                @change=${(ev: Event) => {
                  this._preview = (ev.target as HTMLInputElement).checked;
                }}
              />
              ${t("Simulate watering", "Simular riego")}
            </label>
            ${
              this._preview
                ? html`
                    <label class="vsc-field">
                      ${t("Zone to simulate", "Zona que se va a simular")}
                      <select
                        name="preview-zone"
                        @change=${(ev: Event) => {
                          this._previewZone = (ev.target as HTMLSelectElement).value;
                        }}
                      >
                        <option value="" .selected=${!this._previewZone}>
                          ${t("All zones", "Todas las zonas")}
                        </option>
                        ${this._zoneOptions(config, this._previewZone)}
                      </select>
                    </label>
                    <label class="vsc-check"
                      ><input
                        type="checkbox"
                        .checked=${this._coverage}
                        @change=${(ev: Event) => {
                          this._coverage = (ev.target as HTMLInputElement).checked;
                        }}
                      />
                      ${t("Show full sprinkler coverage", "Mostrar cobertura completa de los aspersores")}
                    </label>
                  `
                : nothing
            }
          </div>
        </div>
        <div
          class="vsc-panel-pane"
          role="tabpanel"
          id="edit-panel"
          aria-labelledby=${"tab-" + this._tab}
        >
          ${
            this._tab === "image"
              ? this._renderImage(config)
              : this._tab === "zones"
                ? this._renderZones(config)
                : this._renderIrrigation(config)
          }
        </div>
      </div>
    `;
  }
}
