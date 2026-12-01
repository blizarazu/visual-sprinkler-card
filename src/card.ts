// Dashboard controls send opening and closing commands. The plan follows the
// entity states reported by Home Assistant.
import { mdiLayersOffOutline, mdiLayersOutline } from "@mdi/js";
import { LitElement, css, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { repeat } from "lit/directives/repeat.js";
import { styleMap } from "lit/directives/style-map.js";
import type { HomeAssistant } from "custom-card-helpers";
import { messages } from "./i18n";
import { DEFAULT_CANVAS, DEFAULT_GARDEN_IMAGE, parseConfig, ZONE_PALETTE } from "./model/config";
import { buttonIcon } from "./render/icons";
import { renderPlan } from "./render/plan";
import type { CardConfig, Point, ZoneConfig } from "./types";

// The helper package's types predate the Home Assistant light and dark theme modes.
type Themes = HomeAssistant["themes"] & { darkMode?: boolean };
type Theme = Record<string, string | number>;
type ThemeWithModes = Theme & { modes?: { light?: Theme; dark?: Theme } };

function cardThemeStyles(themes: Themes | undefined, name: string | undefined) {
  const theme = name ? (themes?.themes[name] as ThemeWithModes | undefined) : undefined;
  if (!theme) return {};
  const { modes, ...base } = theme;
  const variables = { ...base, ...modes?.[themes?.darkMode ? "dark" : "light"] };
  return Object.fromEntries(Object.entries(variables).map(([key, value]) => [`--${key}`, value]));
}

type ZoneState = "active" | "idle" | "opening" | "closing" | "unavailable";
type CommandError = "service" | "timeout";

interface ZoneStatus {
  name: string;
  state: ZoneState;
}

interface Command {
  expected: ZoneState;
  timer: ReturnType<typeof setTimeout>;
}

function zoneState(value?: string): ZoneState {
  switch (value) {
    case "open":
    case "on":
      return "active";
    case "closed":
    case "off":
      return "idle";
    case "opening":
    case "closing":
      return value;
    default:
      return "unavailable";
  }
}

function zoneAnchor(config: CardConfig, entity: string): Point | undefined {
  const head = config.sprinklers.find((item) => item.zone === entity);
  if (head) {
    return [head.x, head.y];
  }
  const line = config.drip_lines.find((item) => item.zone === entity);
  if (line) {
    const middle = Math.floor((line.points.length - 1) / 2);
    const [x, y] = line.points[middle];
    const [nextX, nextY] = line.points[middle + 1];
    return [(x + nextX) / 2, (y + nextY) / 2];
  }
  return undefined;
}

@customElement("visual-sprinkler-card")
export class VisualSprinklerCard extends LitElement {
  static styles = css`
    :host {
      display: block;
    }
    ha-card {
      display: block;
      --vsc-card-padding: var(--ha-space-2, 8px);
      padding: var(--vsc-card-padding);
      overflow: hidden;
      border-radius: var(--ha-card-border-radius, 12px);
    }
    ha-card:not(:defined) {
      box-sizing: border-box;
      background: var(--ha-card-background, var(--card-background-color, white));
      border: var(--ha-card-border-width, 1px) solid
        var(--ha-card-border-color, var(--divider-color, #e0e0e0));
      box-shadow: var(--ha-card-box-shadow, none);
      color: var(--primary-text-color);
    }
    .plan {
      position: relative;
      border-radius: max(0px, calc(var(--ha-card-border-radius, 12px) - var(--vsc-card-padding)));
      overflow: hidden;
    }
    .plan > svg {
      display: block;
      width: 100%;
      height: auto;
    }
    [data-head],
    [data-drip-trace] {
      cursor: pointer;
    }
    .preview [data-head],
    .preview [data-drip-trace] {
      cursor: inherit;
    }
    [data-water],
    [data-drip-flow] {
      pointer-events: none;
    }
    button {
      font: inherit;
      cursor: pointer;
      border: 0;
    }
    button:focus-visible {
      outline: 3px solid var(--primary-color, #007fa5);
      outline-offset: -3px;
    }
    button[aria-disabled="true"] {
      cursor: default;
    }
    .map-button {
      position: absolute;
      left: clamp(22px, var(--map-x), calc(100% - 22px));
      top: clamp(22px, var(--map-y), calc(100% - 22px));
      transform: translate(-50%, -50%);
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      padding: 0;
      background: transparent;
      color: white;
      border-radius: 50%;
    }
    .map-button:hover,
    .map-button:focus-visible {
      z-index: 1;
    }
    .map-button .symbol {
      position: relative;
      min-width: 26px;
      height: 26px;
      display: grid;
      place-items: center;
      padding-inline: 2px;
      box-sizing: border-box;
      border-radius: 50%;
      background: #142225;
      border: 2px solid var(--zone-color);
      box-shadow:
        0 0 0 1px #142225,
        0 1px 4px #0008;
      font-size: 13px;
      font-weight: 700;
      line-height: 1;
    }
    .map-state {
      position: absolute;
      inset-inline-end: -6px;
      inset-block-end: -3px;
      display: grid;
      place-items: center;
      width: 13px;
      height: 13px;
      background: #142225;
      border: 1px solid var(--zone-color);
      border-radius: 50%;
      font-size: 10px;
    }
    .coverage-toggle {
      position: absolute;
      bottom: 8px;
      right: 8px;
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      color: #fff;
      background: rgb(24 45 40 / 0.85);
      border: 1px solid rgb(255 255 255 / 0.6);
      border-radius: 50%;
      cursor: pointer;
    }
    .legend {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
      gap: 6px;
      padding-block-start: var(--vsc-card-padding);
    }
    .zone-button {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 44px;
      padding: 4px 10px;
      text-align: start;
      border: 1px solid var(--divider-color, #909995);
      border-radius: var(--ha-border-radius-md, 8px);
      background: var(--secondary-background-color, #f0f4f4);
      background: color-mix(in srgb, currentColor 8%, transparent);
      color: var(--primary-text-color, #142225);
    }
    .zone-button[aria-disabled="true"] {
      opacity: 0.65;
    }
    .zone-button[data-state="active"] {
      border-color: var(--zone-color);
      background: color-mix(in srgb, var(--zone-color) 18%, transparent);
    }
    .zone-button .zone-dot {
      flex: 0 0 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--zone-color);
      box-shadow: 0 0 0 1px var(--divider-color, #909995);
    }
    .zone-button .zone-info {
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .zone-button small {
      display: block;
      color: var(--secondary-text-color, #465658);
    }
    .error {
      padding: 0 12px 10px;
      color: var(--error-color, #b3261e);
    }
    .empty {
      padding: 12px;
      color: var(--secondary-text-color, #465658);
    }
  `;

  @property({ type: Boolean })
  preview = false;

  @state()
  private _config?: CardConfig;

  @state()
  private _statuses = new Map<string, ZoneStatus>();

  @state()
  private _coverageOverride?: boolean;

  private _commands = new Map<string, Command>();
  private _errors = new Map<string, CommandError>();
  private _hass?: HomeAssistant;

  setConfig(config: unknown): void {
    const next = parseConfig(config);
    if (
      next.show_coverage !== this._config?.show_coverage ||
      next.show_coverage_button !== this._config?.show_coverage_button
    ) {
      this._coverageOverride = undefined;
    }
    this._config = next;
    const entities = new Set(this._config.zones.map((zone) => zone.entity));
    for (const [entity, command] of this._commands) {
      if (!entities.has(entity)) {
        this._completeCommand(entity, command);
      }
    }
    for (const entity of this._errors.keys()) {
      if (!entities.has(entity)) {
        this._errors.delete(entity);
      }
    }
    this._updateStatuses();
  }

  set hass(hass: HomeAssistant) {
    const currentMessages = messages(this._hass);
    const previousThemes = this._hass?.themes;
    this._hass = hass;
    this._updateStatuses();
    if (
      currentMessages !== messages(hass) ||
      (this._config?.theme && previousThemes !== hass.themes)
    ) {
      this.requestUpdate();
    }
  }

  get hass(): HomeAssistant | undefined {
    return this._hass;
  }

  disconnectedCallback(): void {
    for (const [entity, command] of this._commands) {
      this._completeCommand(entity, command);
    }
    super.disconnectedCallback();
  }

  getCardSize(): number {
    if (!this._config) {
      return 1;
    }
    return Math.ceil((this._config.canvas.height / this._config.canvas.width) * 8) + 1;
  }

  static getConfigElement(): HTMLElement {
    return document.createElement("visual-sprinkler-card-editor");
  }

  static getStubConfig(hass?: HomeAssistant): CardConfig {
    const zones = Object.keys(hass?.states ?? {})
      .filter((entityId) => entityId.startsWith("valve."))
      .map((entity, index) => ({ entity, color: ZONE_PALETTE[index % ZONE_PALETTE.length] }));

    return {
      type: "custom:visual-sprinkler-card",
      version: 1,
      image: DEFAULT_GARDEN_IMAGE,
      canvas: { ...DEFAULT_CANVAS },
      zones,
      sprinklers: [],
      drip_lines: [],
    };
  }

  private _updateStatuses(): void {
    const statuses = new Map<string, ZoneStatus>();
    let changed = false;
    for (const zone of this._config?.zones ?? []) {
      if (statuses.has(zone.entity)) {
        continue;
      }
      const entity = this._hass?.states[zone.entity];
      const name = zone.name?.trim() || entity?.attributes?.friendly_name || zone.entity;
      const state = zoneState(entity?.state);
      const previous = this._statuses.get(zone.entity);
      statuses.set(zone.entity, { name, state });
      changed ||= previous?.name !== name || previous?.state !== state;

      const command = this._commands.get(zone.entity);
      if (command && state === command.expected) {
        this._completeCommand(zone.entity, command);
      }
    }
    if (changed || statuses.size !== this._statuses.size) {
      this._statuses = statuses;
    }
  }

  private _completeCommand(entity: string, command: Command, error?: CommandError): void {
    if (this._commands.get(entity) !== command) {
      return;
    }
    clearTimeout(command.timer);
    this._commands.delete(entity);
    if (error) {
      this._errors.set(entity, error);
    }
    this.requestUpdate();
  }

  private async _activate(entity: string): Promise<void> {
    const hass = this._hass;
    const current = this._statuses.get(entity)?.state;
    const domain = entity.split(".")[0];
    if (
      !hass ||
      this.preview ||
      this._commands.has(entity) ||
      (current !== "active" && current !== "idle") ||
      !["valve", "switch", "input_boolean"].includes(domain)
    ) {
      return;
    }
    const open = current === "idle";
    const service =
      domain === "valve" ? (open ? "open_valve" : "close_valve") : open ? "turn_on" : "turn_off";
    const command: Command = {
      expected: open ? "active" : "idle",
      timer: setTimeout(() => this._completeCommand(entity, command, "timeout"), 15_000),
    };
    this._commands.set(entity, command);
    this._errors.delete(entity);
    this.requestUpdate();

    try {
      await hass.callService(domain, service, { entity_id: entity });
    } catch {
      this._completeCommand(entity, command, "service");
    }
  }

  private _onPlanClick(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Element) {
      const entity = target.closest("[data-head], [data-drip-trace]")?.getAttribute("data-zone");
      if (entity) {
        void this._activate(entity);
      }
    }
  }

  private _zoneButton(zone: ZoneConfig, number: number, anchor?: Point) {
    const { name, state } = this._statuses.get(zone.entity)!;
    const t = messages(this._hass);
    const pending = this._commands.get(zone.entity);
    const shown = pending ? (pending.expected === "active" ? "opening" : "closing") : state;
    const statusText = {
      active: t("Watering", "Regando"),
      idle: t("Off", "Apagado"),
      opening: t("Starting…", "Iniciando…"),
      closing: t("Stopping…", "Deteniendo…"),
      unavailable: t("Unavailable", "No disponible"),
    }[shown];
    const action =
      state === "active"
        ? t("Stop watering", "Detener riego")
        : t("Start watering", "Iniciar riego");
    const disabled =
      this.preview || shown === "opening" || shown === "closing" || shown === "unavailable";
    const label = disabled ? `${name} · ${statusText}` : `${name} · ${statusText} · ${action}`;
    const symbol = { active: "●", idle: "○", opening: "…", closing: "…", unavailable: "–" }[shown];

    return html`
      <button
        type="button"
        class=${anchor ? "map-button" : "zone-button"}
        style=${styleMap({
          "--zone-color": zone.color,
          ...(anchor ? { "--map-x": `${anchor[0]}%`, "--map-y": `${anchor[1]}%` } : {}),
        })}
        data-entity=${zone.entity}
        data-state=${shown}
        aria-label=${label}
        title=${label}
        aria-disabled=${String(disabled)}
        @click=${() => void this._activate(zone.entity)}
      >
        ${
          anchor
            ? html`<span class="symbol" aria-hidden="true"
                >${number}<span class="map-state">${symbol}</span></span
              >`
            : html`<span class="zone-dot" aria-hidden="true"></span>
                <span class="zone-info">${name}<small>${statusText}</small></span>`
        }
      </button>
    `;
  }

  protected render() {
    const config = this._config;
    if (!config) {
      return nothing;
    }
    const t = messages(this._hass);
    const showCoverage = this._coverageOverride ?? config.show_coverage === true;
    const coverageLabel = t("Show watering area", "Mostrar área de riego");
    const openZones = new Set<string>();
    for (const [entity, status] of this._statuses) {
      if (status.state === "active") {
        openZones.add(entity);
      }
    }
    const zones = [...this._statuses.keys()].map((entity, index) => ({
      zone: config.zones.find((zone) => zone.entity === entity)!,
      number: index + 1,
      anchor: zoneAnchor(config, entity),
    }));
    const legend = config.show_legend === false ? zones.filter(({ anchor }) => !anchor) : zones;

    return html`
      <ha-card style=${styleMap(cardThemeStyles(this._hass?.themes, config.theme))}>
        <div class=${this.preview ? "plan preview" : "plan"} @click=${this._onPlanClick}>
          ${renderPlan(config, openZones, { showCoverage })}
          ${
            config.show_coverage_button && config.sprinklers.length
              ? html`<button
                  type="button"
                  class="coverage-toggle"
                  aria-label=${coverageLabel}
                  aria-pressed=${String(showCoverage)}
                  title=${showCoverage ? t("Hide watering area", "Ocultar área de riego") : coverageLabel}
                  @click=${() => (this._coverageOverride = !showCoverage)}
                >
                  ${buttonIcon(showCoverage ? mdiLayersOutline : mdiLayersOffOutline)}
                </button>`
              : nothing
          }
          ${
            this.preview
              ? nothing
              : repeat(
                  zones.filter(({ anchor }) => anchor),
                  ({ zone }) => zone.entity,
                  ({ zone, number, anchor }) => this._zoneButton(zone, number, anchor),
                )
          }
        </div>
        ${
          legend.length
            ? html`
                <div class="legend" aria-label=${t("Irrigation zones", "Zonas de riego")}>
                  ${repeat(
                    legend,
                    ({ zone }) => zone.entity,
                    ({ zone, number }) => this._zoneButton(zone, number),
                  )}
                </div>
              `
            : nothing
        }
        ${
          config.image === DEFAULT_GARDEN_IMAGE
            ? html`
                <div class="empty">
                  ${t("Add a garden image in the card editor.", "Añade una imagen del jardín en el editor de la tarjeta.")}
                </div>
              `
            : nothing
        }
        <div role="status">
          ${[...this._errors].map(
            ([entity, error]) => html`
              <div class="error">
                ${this._statuses.get(entity)?.name} ·
                ${
                  error === "timeout"
                    ? t(
                        "Home Assistant did not confirm the new state.",
                        "Home Assistant no confirmó el nuevo estado.",
                      )
                    : t("The irrigation command failed.", "No se pudo enviar la orden de riego.")
                }
              </div>
            `,
          )}
        </div>
      </ha-card>
    `;
  }
}
