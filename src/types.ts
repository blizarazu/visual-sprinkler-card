// Configuration schema types for visual-sprinkler-card.
//
// These interfaces mirror the YAML shape documented in the README.
// Field names are a contract: the rest of the codebase
// imports these types and the parseConfig() that validates them.

/** Natural pixel size of the background image; sets the SVG viewBox. */
export interface Canvas {
  width: number;
  height: number;
}

/** A coordinate pair, as [x, y]. Used for drip line polylines. */
export type Point = [number, number];

/** One irrigation zone, bound to a Home Assistant entity. */
export interface ZoneConfig {
  /** entity_id of a valve, switch or input_boolean. */
  entity: string;
  /** Display name; falls back to the entity's friendly name, then to the entity id. */
  name?: string;
  color: string;
}

/** One sprinkler head placed on the canvas. */
export interface SprinklerConfig {
  /** entity_id of the zone this head belongs to; must match a declared zone. */
  zone: string;
  /** % of canvas width. */
  x: number;
  /** % of canvas height. */
  y: number;
  /** Throw radius, % of canvas width. */
  radius: number;
  /** Degrees of coverage. */
  arc: number;
  /** Bearing of the arc's centre; 0 = up, clockwise. */
  heading: number;
  /** rotor | spray — mutually exclusive animations. */
  type: "rotor" | "spray";
  /** rotor only: sweep speed in degrees per second. */
  speed: number;
  /** rotor only: width of the water beam, degrees. */
  beam: number;
  /** Softness of the water edge in SVG viewBox units. */
  blur: number;
}

/** One drip tubing run belonging to a zone. */
export interface DripLineConfig {
  /** entity_id of the zone this tubing belongs to. */
  zone: string;
  /** Thickness as a percentage of plan width. */
  width: number;
  points: Point[];
}

/** The whole card state, as stored in the Lovelace card config. */
export interface CardConfig {
  type: string;
  version: number;
  image: string;
  theme?: string;
  show_coverage?: boolean;
  show_coverage_button?: boolean;
  canvas: Canvas;
  /** Approximate physical width of the image on a calibrated, top-down plan. */
  image_width_m?: number;
  /** Show named zone controls below the plan. Defaults to true. */
  show_legend?: boolean;
  zones: ZoneConfig[];
  sprinklers: SprinklerConfig[];
  drip_lines: DripLineConfig[];
}
