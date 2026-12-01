import { html, nothing } from "lit";
import { live } from "lit/directives/live.js";
import type { HomeAssistant } from "custom-card-helpers";
import { messages, type Translate } from "../i18n";
import { DRIP_WIDTH, ZONE_PALETTE } from "../model/config";
import { sweepFromLimits, sweepLimits } from "../model/geometry";
import type { SprinklerConfig, ZoneConfig } from "../types";

export const ZONE_ENTITY_DOMAINS = ["valve", "switch", "input_boolean"];

export function zoneFallbackName(entity: string, hass?: HomeAssistant): string {
  return hass?.states?.[entity]?.attributes?.friendly_name || entity;
}

function renderEntityPicker(
  hass: HomeAssistant | undefined,
  value: string,
  onChange: (value: string) => void,
  label: string,
  excluded: string[],
) {
  if (customElements.get("ha-entity-picker")) {
    return html`
      <ha-entity-picker
        .hass=${hass}
        .value=${live(value)}
        .includeDomains=${ZONE_ENTITY_DOMAINS}
        .excludeEntities=${excluded}
        .label=${label}
        allow-custom-entity
        @value-changed=${(ev: CustomEvent<{ value?: string }>) => onChange(ev.detail.value ?? "")}
      ></ha-entity-picker>
    `;
  }
  return html`
    <label class="vsc-field">
      ${label}
      <input
        type="text"
        name="zone-entity"
        .value=${live(value)}
        placeholder="valve.demo_zone_1"
        @change=${(ev: Event) => onChange((ev.target as HTMLInputElement).value)}
      />
    </label>
  `;
}

export function renderZonePanel(
  zone: ZoneConfig,
  hass: HomeAssistant | undefined,
  onChange: (patch: Partial<ZoneConfig>) => void,
  onRemove: () => void,
  excluded: string[],
  expanded: boolean,
  onToggle: () => void,
) {
  const t = messages(hass);
  const title = zone.name || zoneFallbackName(zone.entity, hass) || t("New zone", "Zona nueva");
  return html`
    <div class="vsc-panel vsc-zone-panel">
      <div class="vsc-zone-header">
        <button
          type="button"
          class="vsc-zone-toggle"
          aria-expanded=${String(expanded)}
          @click=${onToggle}
        >
          <span aria-hidden="true">${expanded ? "▾" : "▸"}</span>
          <span
            aria-hidden="true"
            class="vsc-zone-color"
            style="background-color:${zone.color}"
          ></span>
          ${title}
        </button>
        <button
          type="button"
          class="vsc-button"
          aria-label=${t("Remove zone", "Quitar zona") + ": " + title}
          @click=${onRemove}
        >
          ${t("Remove zone", "Quitar zona")}
        </button>
      </div>
      <div class="vsc-panel" ?hidden=${!expanded}>
        ${renderEntityPicker(
          hass,
          zone.entity,
          (value) => onChange({ entity: value }),
          t("Irrigation entity", "Entidad de riego"),
          excluded,
        )}
        <label class="vsc-field">
          ${t("Name", "Nombre")}
          <input
            type="text"
            name="zone-name"
            .value=${zone.name ?? ""}
            placeholder=${zoneFallbackName(zone.entity, hass)}
            @change=${(ev: Event) => onChange({ name: (ev.target as HTMLInputElement).value })}
          />
        </label>
        <label class="vsc-field">
          ${t("Colour", "Color")}
          <input
            type="color"
            name="zone-color"
            .value=${zone.color}
            @change=${(ev: Event) => onChange({ color: (ev.target as HTMLInputElement).value })}
          />
        </label>
        <div class="vsc-swatches">
          ${ZONE_PALETTE.map(
            (swatch) => html`
              <button
                type="button"
                class="vsc-swatch"
                style="background:${swatch}"
                aria-pressed=${String(zone.color === swatch)}
                aria-label=${t("Use colour", "Usar color") + " " + swatch}
                @click=${() => onChange({ color: swatch })}
              ></button>
            `,
          )}
        </div>
      </div>
    </div>
  `;
}

function numberField(
  label: string,
  name: string,
  value: number,
  onChange: (value: number) => void,
  min: number,
  max?: number,
  prefix = "sprinkler-",
) {
  return html`
    <label class="vsc-field">
      ${label}
      <input
        type="number"
        name=${prefix + name}
        .value=${live(String(Number(value.toFixed(2))))}
        min=${min}
        max=${max ?? nothing}
        step="any"
        @change=${(ev: Event) => {
          const input = ev.target as HTMLInputElement;
          if (!Number.isFinite(input.valueAsNumber) || !input.validity.valid) {
            input.value = String(Number(value.toFixed(2)));
            return;
          }
          onChange(input.valueAsNumber);
        }}
      />
    </label>
  `;
}

export function renderDripWidth(width: number, onChange: (width: number) => void, t: Translate) {
  return numberField(
    t("Line thickness (% of image width)", "Grosor del tramo (% del ancho de la imagen)"),
    "width",
    width,
    onChange,
    DRIP_WIDTH.min,
    DRIP_WIDTH.max,
    "drip-",
  );
}

type Sweep = Pick<SprinklerConfig, "arc" | "heading">;

export function renderSweepFields(sweep: Sweep, onChange: (sweep: Sweep) => void, t: Translate) {
  const { start, end } = sweepLimits(sweep.arc, sweep.heading);
  return html`
    ${numberField(t("From (°)", "Desde (°)"), "start", start, (value) => onChange(sweepFromLimits(value, end)), 0, 360)}
    ${numberField(t("To (°)", "Hasta (°)"), "end", end, (value) => onChange(sweepFromLimits(start, value)), 0, 360)}
  `;
}

export function renderSprinklerPanel(
  sprinkler: SprinklerConfig,
  onChange: (patch: Partial<SprinklerConfig>) => void,
  t: Translate,
  imageWidthMeters?: number,
) {
  return html`
    <div class="vsc-panel vsc-sprinkler-panel">
      <label class="vsc-field">
        ${t("Sprinkler type", "Tipo de aspersor")}
        <select
          name="sprinkler-type"
          .value=${sprinkler.type}
          @change=${(ev: Event) =>
            onChange({
              type: (ev.target as HTMLSelectElement).value === "spray" ? "spray" : "rotor",
            })}
        >
          <option value="rotor">${t("Rotor", "Rotativo")}</option>
          <option value="spray">${t("Fixed spray", "Difusor fijo")}</option>
        </select>
      </label>
      <div class="vsc-fields">
        ${numberField(t("Direction (°)", "Orientación (°)"), "heading", sprinkler.heading, (heading) => onChange({ heading }), 0, 360)}
        ${numberField(t("Coverage arc (°)", "Arco de cobertura (°)"), "arc", sprinkler.arc, (arc) => onChange({ arc }), 1, 360)}
        ${
          imageWidthMeters
            ? numberField(
                t("Approximate reach (m)", "Alcance aproximado (m)"),
                "radius-m",
                (sprinkler.radius * imageWidthMeters) / 100,
                (meters) => onChange({ radius: (meters * 100) / imageWidthMeters }),
                imageWidthMeters * 0.005,
                imageWidthMeters,
              )
            : numberField(
                t("Reach (% of image width)", "Alcance (% del ancho de la imagen)"),
                "radius",
                sprinkler.radius,
                (radius) => onChange({ radius }),
                0.5,
                100,
              )
        }
      </div>
      <details>
        <summary>${t("Sweep limits", "Límites de giro")}</summary>
        <div class="vsc-fields">${renderSweepFields(sprinkler, onChange, t)}</div>
      </details>
      <details>
        <summary>${t("Animation settings", "Ajustes de animación")}</summary>
        <div class="vsc-fields">
          ${
            sprinkler.type === "rotor"
              ? html`
                  ${numberField(t("Sweep speed (°/s)", "Velocidad de giro (°/s)"), "speed", sprinkler.speed, (speed) => onChange({ speed }), 1)}
                  ${numberField(t("Beam width (°)", "Anchura del chorro (°)"), "beam", sprinkler.beam, (beam) => onChange({ beam }), 1, 360)}
                `
              : nothing
          }
          ${numberField(t("Edge softness", "Difuminado del borde"), "blur", sprinkler.blur, (blur) => onChange({ blur }), 0)}
        </div>
      </details>
    </div>
  `;
}
