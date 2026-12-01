// Card configuration schema, defaults and validation.
//
// A config with no `version` is treated as version 1 (see the YAML reference
// in README.md). There is exactly one version today, so no migration machinery
// exists yet — this file only parses and validates the current shape.
//
// Hand-written validation on purpose: the surface is small and a schema
// library would add weight to a bundle that must stay lean.

import type {
  CardConfig,
  Canvas,
  DripLineConfig,
  Point,
  SprinklerConfig,
  ZoneConfig,
} from "../types";
import { normalizeAngle } from "./geometry";

const DEFAULT_TYPE = "custom:visual-sprinkler-card";

export {
  exampleGardenCanvas as DEFAULT_CANVAS,
  exampleGardenImage as DEFAULT_GARDEN_IMAGE,
} from "../render/example-garden";

/**
 * Fallback swatches for a zone declared without a `color`, cycled by the
 * zone's index so a freshly stubbed config (see `card.ts`'s
 * `getStubConfig()`) with several uncoloured zones still renders each one
 * distinguishably.
 * Exported so the editor can offer the same swatches.
 */
export const ZONE_PALETTE = [
  "#F9C74F",
  "#F94144",
  "#4CC9F0",
  "#C77DFF",
  "#F3722C",
  "#FF8FAB",
] as const;

export const DRIP_WIDTH = { min: 0.1, max: 4, default: 0.8 } as const;

export const SPRINKLER_DEFAULTS = {
  arc: 360,
  heading: 0,
  speed: 6,
  beam: 6,
  blur: 5,
} as const;

/** Parses and validates a raw Lovelace card config, applying defaults. */
export function parseConfig(raw: unknown): CardConfig {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("Card configuration must be an object.");
  }
  const { image_width_m, show_legend, theme, show_coverage, show_coverage_button, ...config } =
    raw as Record<string, unknown>;

  if (typeof config.image !== "string" || config.image.length === 0) {
    throw new Error("Card configuration is missing a required 'image' field.");
  }

  const canvas = parseCanvas(config.canvas);
  const zones = parseZones(config.zones);
  const zoneEntities = new Set(zones.map((zone) => zone.entity));

  return {
    ...config,
    type: typeof config.type === "string" ? config.type : DEFAULT_TYPE,
    version: typeof config.version === "number" ? config.version : 1,
    image: config.image,
    ...(typeof theme === "string" && theme ? { theme } : {}),
    show_coverage: show_coverage === true,
    show_coverage_button: show_coverage_button === true,
    canvas,
    ...(isPositiveNumber(image_width_m) ? { image_width_m } : {}),
    ...(typeof show_legend === "boolean" ? { show_legend } : {}),
    zones,
    sprinklers: parseSprinklers(config.sprinklers, zoneEntities),
    drip_lines: parseDripLines(config.drip_lines, zoneEntities),
  };
}

function parseCanvas(raw: unknown): Canvas {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("Card configuration is missing a valid 'canvas' field.");
  }
  const { width, height } = raw as Record<string, unknown>;
  if (!isPositiveNumber(width) || !isPositiveNumber(height)) {
    throw new Error(
      "Card configuration has an invalid 'canvas': 'width' and 'height' must be positive numbers.",
    );
  }
  return { width, height };
}

function parseZones(raw: unknown): ZoneConfig[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const zones: ZoneConfig[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const { entity, name, color } = item as Record<string, unknown>;
    if (typeof entity !== "string" || entity.length === 0) {
      continue;
    }
    zones.push({
      entity,
      ...(typeof name === "string" ? { name } : {}),
      color: typeof color === "string" ? color : ZONE_PALETTE[zones.length % ZONE_PALETTE.length],
    });
  }
  return zones;
}

function parseSprinklers(raw: unknown, zoneEntities: Set<string>): SprinklerConfig[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.map((item) => parseSprinkler(item, zoneEntities));
}

function parseSprinkler(raw: unknown, zoneEntities: Set<string>): SprinklerConfig {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("Sprinkler configuration must be an object.");
  }
  const { zone, x, y, radius, arc, heading, type, speed, beam, blur } = raw as Record<
    string,
    unknown
  >;

  const zoneId = requireDeclaredZone(zone, zoneEntities, "Sprinkler");
  const coverage = clamp(numberOr(arc, SPRINKLER_DEFAULTS.arc), 1, 360);

  return {
    zone: zoneId,
    x: clamp(numberOr(x, 0), 0, 100),
    y: clamp(numberOr(y, 0), 0, 100),
    radius: clamp(numberOr(radius, 0.5), 0.5, 100),
    // `arc`, `speed` and `beam` all end up as a divisor or a swept span in
    // render/animation.ts's duration math (`2 * (arc - beam) / speed`, or
    // `360 / speed` for a full turn). A zero here — one keystroke away in
    // the editor's numeric fields when the user clears one — divides by
    // zero, produces `Infinity`, and interpolates into the CSS as the
    // literal token "Infinitys", an invalid `animation-duration` the
    // browser silently drops (falling back to `0s`, so the head appears to
    // just stop). `arc: 0` separately renders as an invisible water sector
    // regardless of speed. Flooring all three at 1 here — the loading
    // boundary, so every consumer downstream can assume it — closes off
    // both failure modes at once.
    arc: coverage,
    heading: normalizeAngle(numberOr(heading, SPRINKLER_DEFAULTS.heading)),
    type: type === "spray" ? "spray" : "rotor",
    speed: Math.max(1, numberOr(speed, SPRINKLER_DEFAULTS.speed)),
    beam: clamp(numberOr(beam, SPRINKLER_DEFAULTS.beam), 1, 360),
    blur: Math.max(0, numberOr(blur, SPRINKLER_DEFAULTS.blur)),
  };
}

function parseDripLines(raw: unknown, zoneEntities: Set<string>): DripLineConfig[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const lines: DripLineConfig[] = [];
  for (const item of raw) {
    const line = parseDripLine(item, zoneEntities);
    if (line !== null) {
      lines.push(line);
    }
  }
  return lines;
}

function parseDripLine(raw: unknown, zoneEntities: Set<string>): DripLineConfig | null {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("Drip line configuration must be an object.");
  }
  const { zone, points, width } = raw as Record<string, unknown>;
  const zoneId = requireDeclaredZone(zone, zoneEntities, "Drip line");

  const parsedPoints: Point[] = Array.isArray(points)
    ? points.filter(isPoint).map(([x, y]) => [clamp(x, 0, 100), clamp(y, 0, 100)])
    : [];
  if (parsedPoints.length < 2) {
    return null;
  }
  return {
    zone: zoneId,
    points: parsedPoints,
    width: clamp(numberOr(width, DRIP_WIDTH.default), DRIP_WIDTH.min, DRIP_WIDTH.max),
  };
}

/** Validates that `zone` is a string referencing a zone declared in `zones`. */
function requireDeclaredZone(zone: unknown, zoneEntities: Set<string>, subject: string): string {
  if (typeof zone !== "string" || zone.length === 0) {
    throw new Error(`${subject} is missing a valid 'zone' entity id.`);
  }
  if (!zoneEntities.has(zone)) {
    throw new Error(
      `${subject} references undeclared zone "${zone}". Declare it under 'zones' first.`,
    );
  }
  return zone;
}

function isPoint(value: unknown): value is Point {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1])
  );
}

function isPositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
