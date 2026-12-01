// Sector, bearing and canvas-scaling geometry helpers.
//
// `headingFromDelta` (and the `heading` it produces) is a compass bearing:
// 0 = up, increasing clockwise. This is the convention the config's
// `heading` field uses, and the one a user drags a rim handle to set.

import type { Canvas } from "../types";

/** Rounds to two decimals as a number, so string interpolation drops trailing zeros. */
function round2(value: number): number {
  return Number(value.toFixed(2));
}

/** Wraps any angle in degrees into [0, 360). */
export function normalizeAngle(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/**
 * Converts a screen-space delta into a compass bearing: 0 = up, increasing
 * clockwise. Used when dragging a sprinkler's rim handle to set `heading`.
 */
export function headingFromDelta(dx: number, dy: number): number {
  return normalizeAngle((Math.atan2(dy, dx) * 180) / Math.PI + 90);
}

/**
 * An `arc` at or above this is treated as a full turn rather than a wedge.
 * Shared with `render/animation.ts`, which must agree on the same cutoff:
 * below it, a head is drawn as a wedge and animated as a partial sweep;
 * at or above it, drawn as a full circle and animated as a continuous spin.
 * A single head can never be one and not the other.
 */
export const FULL_TURN_ARC_THRESHOLD = 360;

/** Clockwise sweep limits as edited on the plan, with north at 0°. */
export function sweepLimits(arc: number, heading: number) {
  const start = round2(normalizeAngle(heading - arc / 2)) % 360;
  const end = round2(normalizeAngle(heading + arc / 2)) % 360;
  return { start, end: end === 0 ? 360 : end };
}

export function sweepFromLimits(start: number, end: number) {
  const arc = Math.max(1, normalizeAngle(end - start) || 360);
  return { arc, heading: normalizeAngle(start + arc / 2) };
}

/**
 * Path data for a water sector of the given `radius`, `arc` (degrees of
 * coverage) and `heading` (bearing of the arc's centre), centred on the
 * origin so the caller's `<g>` can translate it into place and, for a rotor,
 * a CSS animation can rotate it without recomputing the path.
 */
export function sectorPath(radius: number, arc: number, heading: number): string {
  const r = round2(radius);

  if (arc >= FULL_TURN_ARC_THRESHOLD) {
    // A full circle is rotationally symmetric, so `heading` has no effect here.
    return `M ${-r} 0 A ${r} ${r} 0 1 0 ${r} 0 A ${r} ${r} 0 1 0 ${-r} 0 Z`;
  }

  const start = ((heading - arc / 2 - 90) * Math.PI) / 180;
  const end = ((heading + arc / 2 - 90) * Math.PI) / 180;
  const x0 = round2(radius * Math.cos(start));
  const y0 = round2(radius * Math.sin(start));
  const x1 = round2(radius * Math.cos(end));
  const y1 = round2(radius * Math.sin(end));
  const largeArcFlag = arc > 180 ? 1 : 0;

  return `M 0 0 L ${x0} ${y0} A ${r} ${r} 0 ${largeArcFlag} 1 ${x1} ${y1} Z`;
}

/** Converts a percentage coordinate (as stored in config) into viewBox units. */
export function toCanvas(x: number, y: number, canvas: Canvas): { cx: number; cy: number } {
  return { cx: (x / 100) * canvas.width, cy: (y / 100) * canvas.height };
}

/**
 * The sprinkler head marker's radius, in viewBox units. The viewBox is the
 * uploaded photo's own natural pixel size (docs/ARCHITECTURE.md §Data
 * model), not a fixed drawing surface — a garden photographed on a phone can
 * be thousands of pixels wide, where a constant chosen for the project's
 * small test canvas could shrink to sub-pixel. Scaling from `canvas.width`
 * keeps the marker visible (and, floored at 3, never smaller than that even
 * on a tiny canvas). `render/plan.ts` and the editor's `canvas.ts` both
 * derive their hit targets from this single function, proportionally, so the
 * marker and everything that must line up with it (the tap target that
 * toggles the valve, the rim handle, a drip run's hit area) scale together.
 */
export function headMarkerRadius(canvas: Canvas): number {
  return Math.max(3, canvas.width * 0.008);
}

/**
 * A canvas-relative line-weight unit, in viewBox units, for the thin
 * strokes and dash patterns that are not the head marker itself but face
 * the exact same problem: the drip line's trace and flowing dashes
 * (`render/plan.ts`), and the editor's selection ring and rim-handle
 * outline (`editor/canvas.ts`). Derived from `headMarkerRadius` — the same
 * canvas-relative scale, not a second independent one — so every fixed
 * viewBox dimension in the plan and its editor overlay is ultimately a
 * multiple of one function. Floored at 1 so a stroke never thins to
 * invisible on a tiny canvas either.
 */
export function lineWeight(canvas: Canvas): number {
  return Math.max(1, headMarkerRadius(canvas) / 3);
}
