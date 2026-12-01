// Per-head sweep and fixed-spray keyframes. All active heads start immediately.

import { FULL_TURN_ARC_THRESHOLD, normalizeAngle } from "../model/geometry";
import type { SprinklerConfig } from "../types";

export interface SprinklerAnimation {
  /** Unique @keyframes name for this head. */
  name: string;
  /** A @keyframes block plus the class rule that plays it. No delay inside. */
  css: string;
  /** Space-separated class tokens for the animated element: `vsc-sprinkler-anim vsc-sprinkler-anim-<index>`. */
  className: string;
}

/** Rounds to two decimals as a number, so string interpolation drops trailing zeros. */
function round2(value: number): number {
  return Number(value.toFixed(2));
}

/** A rotor's duration never drops below this, however narrow or fast the head. */
const MIN_DURATION_SECONDS = 1.5;

/**
 * Floors `raw` at `MIN_DURATION_SECONDS`, the same as `Math.max` — except
 * `Math.max` lets a non-finite value straight through (`Math.max(1.5,
 * Infinity)` is `Infinity`; `Math.max(1.5, NaN)` is `NaN`), and a rotor's
 * duration is `<span> / s.speed`, which is `Infinity` for `speed: 0` and
 * `NaN` for a non-numeric speed. Both interpolate into the emitted CSS as
 * the literal token "Infinitys"/"NaNs", an invalid `animation-duration`
 * the browser drops. `parseConfig` floors `speed` at 1 before a saved
 * config ever reaches this function, but the editor's canvas renders the
 * *unparsed* config live as the user types, so this floor has to hold on
 * its own regardless of what `parseConfig` has or hasn't done yet.
 */
function safeDuration(raw: number): number {
  return Number.isFinite(raw) ? Math.max(MIN_DURATION_SECONDS, round2(raw)) : MIN_DURATION_SECONDS;
}

/** A spray's fixed opacity-pulse duration, reused from the validated prototype. */
const SPRAY_PULSE_SECONDS = 2.6;

/**
 * Shared marker class every head's `className` carries, for the reduced-motion
 * selector. Exported so `render/plan.ts` targets the exact same literal in its
 * own reduced-motion rule instead of keeping a second, hand-synced copy — a
 * cross-module string contract kept in sync by hand is one careless rename
 * away from a reduced-motion rule that silently matches nothing.
 */
export const SHARED_MARKER_CLASS = "vsc-sprinkler-anim";

function indexClass(index: number): string {
  return `${SHARED_MARKER_CLASS}-${index}`;
}

/** Leave room for a moving jet even when its configured width exceeds the sector. */
export function jetWidth(s: SprinklerConfig): number {
  return Math.min(s.beam, s.arc / 2);
}

function rotorAnimation(s: SprinklerConfig, index: number): { name: string; css: string } {
  const name = `vsc-sprinkler-sweep-${index}`;
  const cls = indexClass(index);

  if (s.arc >= FULL_TURN_ARC_THRESHOLD) {
    // No `2×` here, unlike the partial-arc branch below: a full turn never
    // sweeps back, so one revolution at `speed` degrees per second is just
    // `360 / speed` — the same constant-angular-speed model with the round
    // trip removed, not a different formula.
    const start = normalizeAngle(s.heading - 180);
    const duration = safeDuration(360 / s.speed);
    const css = `@keyframes ${name} {
  0% { transform: rotate(${start}deg); }
  100% { transform: rotate(${start + 360}deg); }
}
.${cls} {
  animation-name: ${name};
  animation-duration: ${duration}s;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}
`;
    return { name, css };
  }

  const heading = normalizeAngle(s.heading);
  const halfArc = s.arc / 2;
  const halfBeam = jetWidth(s) / 2;
  // Edges of the arc, inset inward by half the beam width on each side.
  const start = round2(heading - halfArc + halfBeam);
  const end = round2(heading + halfArc - halfBeam);
  const span = Math.max(6, s.arc - jetWidth(s));
  const duration = safeDuration((2 * span) / s.speed);

  const css = `@keyframes ${name} {
  0%, 100% { transform: rotate(${start}deg); }
  50% { transform: rotate(${end}deg); }
}
.${cls} {
  animation-name: ${name};
  animation-duration: ${duration}s;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
}
`;
  return { name, css };
}

function sprayAnimation(index: number): { name: string; css: string } {
  const name = `vsc-sprinkler-pulse-${index}`;
  const css = `@keyframes ${name} {
  0%, 100% { opacity: 0.55; }
  50% { opacity: 1; }
}
.${indexClass(index)} {
  animation-name: ${name};
  animation-duration: ${SPRAY_PULSE_SECONDS}s;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
}
`;
  return { name, css };
}

/**
 * Derives the CSS sweep or pulse animation for one sprinkler head. `rotor`
 * and `spray` are mutually exclusive: a rotor only sweeps, a spray only
 * pulses opacity, never both.
 */
export function sprinklerAnimation(s: SprinklerConfig, index: number): SprinklerAnimation {
  const { name, css } = s.type === "rotor" ? rotorAnimation(s, index) : sprayAnimation(index);

  return {
    name,
    css,
    className: `${SHARED_MARKER_CLASS} ${indexClass(index)}`,
  };
}
