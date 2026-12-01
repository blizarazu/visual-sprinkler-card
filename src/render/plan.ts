// Shared SVG garden plan used by the dashboard and editor.

import { mdiSprinklerVariant } from "@mdi/js";
import { nothing, svg, type SVGTemplateResult } from "lit";
import { headMarkerRadius, lineWeight, sectorPath, toCanvas } from "../model/geometry";
import {
  SHARED_MARKER_CLASS,
  jetWidth,
  sprinklerAnimation,
  type SprinklerAnimation,
} from "./animation";
import type { Canvas, CardConfig, SprinklerConfig } from "../types";

/** Class carried by a drip line's flowing-dashes overlay. Ours, not animation.ts's. */
const DRIP_FLOW_CLASS = "vsc-drip-flow";

/** Rounds to two decimals as a number, so string interpolation drops trailing zeros. */
function round2(value: number): number {
  return Number(value.toFixed(2));
}

/**
 * Converts a sprinkler's `radius` (a percentage of canvas *width*, per
 * docs/ARCHITECTURE.md, so a circle stays a circle on both axes) into
 * viewBox units — the same units `sectorPath`'s own `radius` parameter is
 * in (see geometry.test.ts: `sectorPath(10, ...)` produces literal `10`s in
 * the path data, not a percentage). Callers must convert before handing a
 * config radius to `sectorPath`; the gradient anchored on that same water
 * uses this exact value too, so its rim lines up with the sector's rim.
 */
function toWaterRadius(radiusPercent: number, canvas: Canvas): number {
  return round2((radiusPercent / 100) * canvas.width);
}

/** Stream lengths and droplet spacing are local to a unit throw radius. */
function renderStream(angle: number, reach: number, index: number) {
  const drift = index % 2 === 0 ? 1.6 : -1.2;
  const d = `M 0 0 Q 0 -45 ${drift} ${-reach}`;
  const core = index % 3 === 0;
  return svg`<g transform="rotate(${angle})" fill="none" stroke-linecap="round">
    <path d="${d}" stroke="url(#vsc-stream)" stroke-width="${core ? 1 : 0.56}"></path>
    <path class="vsc-droplets" d="${d}" pathLength="100" stroke="url(#vsc-drop)"
      stroke-width="${core ? 0.95 : 0.65}" stroke-dasharray="1.8 3.2 .5 4.5"
      style="--drop-offset: ${index * 2}" stroke-dashoffset="${index * 2}"></path>
  </g>`;
}

function renderWater(
  sprinkler: SprinklerConfig,
  radius: number,
  cx: number,
  cy: number,
  color: string,
  anim: SprinklerAnimation,
  index: number,
): SVGTemplateResult {
  const rotor = sprinkler.type === "rotor";
  const width = rotor ? jetWidth(sprinkler) : sprinkler.arc;
  const bearing = rotor ? 0 : sprinkler.heading;
  const coverage = sectorPath(radius, sprinkler.arc, sprinkler.heading);
  const count = rotor ? 7 : Math.max(3, Math.ceil(width / 12));
  const clipId = `vsc-coverage-${index}`;
  return svg`
    <g transform="translate(${cx},${cy})" pointer-events="none">
      <defs>
        <filter id="vsc-mist-${index}" filterUnits="userSpaceOnUse" x="${-radius}" y="${-radius}" width="${radius * 2}" height="${radius * 2}">
          <feGaussianBlur stdDeviation="${sprinkler.blur}"></feGaussianBlur>
        </filter>
        <radialGradient id="vsc-falloff-${index}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${radius}">
          <stop offset=".03" stop-color="white" stop-opacity=".95"></stop>
          <stop offset=".22" stop-color="white" stop-opacity=".88"></stop>
          <stop offset=".55" stop-color="white" stop-opacity=".55"></stop>
          <stop offset=".8" stop-color="white" stop-opacity=".2"></stop>
          <stop offset=".97" stop-color="white" stop-opacity="0"></stop>
        </radialGradient>
        <mask id="vsc-fade-${index}" maskUnits="userSpaceOnUse" x="${-radius}" y="${-radius}" width="${radius * 2}" height="${radius * 2}">
          <circle r="${radius}" fill="url(#vsc-falloff-${index})"></circle>
        </mask>
      </defs>
      ${
        rotor
          ? svg`<path data-water class="vsc-water-static" d="${coverage}" fill="${color}"
              fill-opacity=".5" mask="url(#vsc-fade-${index})"></path>`
          : nothing
      }
      <clipPath id="${clipId}"><path d="${coverage}"></path></clipPath>
      <g clip-path="url(#${clipId})" mask="url(#vsc-fade-${index})">
        <g data-water class="${anim.className}${rotor ? " vsc-water-rotor" : ""}">
          <g filter="url(#vsc-mist-${index})">
            <path d="${sectorPath(radius, Math.min(360, width * 2.6), bearing)}" fill="${color}" opacity=".16"></path>
            <path d="${sectorPath(radius, width, bearing)}" fill="#d8f4ff" opacity=".28"></path>
            ${
              rotor
                ? svg`<path d="${sectorPath(radius, width * 0.64, bearing)}" fill="#e0f8ff" opacity=".32"></path>
            <path d="${sectorPath(radius, width * 0.27, bearing)}" fill="#f5fdff" opacity=".7"></path>`
                : nothing
            }
          </g>
          <g transform="scale(${radius / 100})" opacity=".48">
            ${Array.from({ length: count }, (_, i) => {
              const fraction = (i + 0.5) / count - 0.5;
              const reach = 99 - Math.abs(fraction) * 26 - (i % 2) * 5;
              return renderStream(bearing + fraction * width, reach, i);
            })}
          </g>
        </g>
      </g>
    </g>`;
}

function renderHead(
  sprinkler: SprinklerConfig,
  color: string,
  cx: number,
  cy: number,
  markerRadius: number,
) {
  return svg`
    <g data-head data-zone="${sprinkler.zone}" transform="translate(${cx},${cy}) scale(${markerRadius / 5})" style="cursor:pointer">
      <title>${sprinkler.zone}</title>
      <circle r="12" fill="transparent"></circle>
      <path d="${mdiSprinklerVariant}" transform="translate(-12,-12)" fill="${color}"
        style="filter:drop-shadow(0 1px 2px rgb(0 0 0 / .95))"></path>
    </g>`;
}

function renderStyle(animationCss: string, unit: number): string {
  // The flowing-dash pattern, in canvas-relative `unit`s (see
  // `lineWeight`) rather than fixed viewBox numbers, so it stays
  // proportioned to the drip trace's own stroke width at any canvas size.
  // The offset is one full dash-plus-gap cycle — computed, not a second
  // independent constant — so the dash animation always loops seamlessly
  // whatever `unit` turns out to be.
  const dripDash = round2(unit * 5);
  const dripGap = round2(unit * 8);
  const dripOffset = round2(-(dripDash + dripGap));

  return `
    .${SHARED_MARKER_CLASS} {
      transform-origin: 0 0;
    }
    @keyframes vsc-jet-flow { to { stroke-dashoffset: calc(var(--drop-offset) - 10); } }
    .vsc-droplets { animation: vsc-jet-flow .42s linear infinite; }
    ${animationCss}
    @keyframes vsc-drip-flow-dash {
      to { stroke-dashoffset: ${dripOffset}; }
    }
    .${DRIP_FLOW_CLASS} {
      stroke-dasharray: ${dripDash} ${dripGap};
      animation: vsc-drip-flow-dash 1.5s linear infinite;
    }
    .vsc-water-static {
      display: none;
    }
    @media (prefers-reduced-motion: reduce) {
      .${SHARED_MARKER_CLASS}, .${DRIP_FLOW_CLASS}, .vsc-droplets { animation: none; }
      .vsc-water-static {
        display: block;
      }
      .vsc-water-rotor {
        display: none;
      }
    }
  `;
}

/**
 * Draws the garden plan: the background image, every sprinkler head (always)
 * and its water (only while its zone is open), and every drip line's tubing
 * trace (always) with flowing dashes (only while its zone is open). Pure:
 * the same config and the same open set always produce the same template.
 */
export function renderPlan(
  config: CardConfig,
  openZones: Set<string>,
  options: {
    previewHead?: number;
    showCoverage?: boolean;
  } = {},
): SVGTemplateResult {
  const showCoverage = options.showCoverage ?? config.show_coverage === true;
  const { canvas } = config;
  const markerRadius = headMarkerRadius(canvas);
  const strokeWidth = round2(lineWeight(canvas));

  const zoneColor = new Map(config.zones.map((zone) => [zone.entity, zone.color] as const));

  let animationCss = "";
  const footprints: SVGTemplateResult[] = [];
  const waterTemplates: SVGTemplateResult[] = [];
  const headTemplates: SVGTemplateResult[] = [];

  config.sprinklers.forEach((sprinkler, index) => {
    const { cx, cy } = toCanvas(sprinkler.x, sprinkler.y, canvas);
    const color = zoneColor.get(sprinkler.zone) ?? "#ffffff";
    headTemplates.push(renderHead(sprinkler, color, cx, cy, markerRadius));

    const radius = toWaterRadius(sprinkler.radius, canvas);
    if (showCoverage) {
      footprints.push(svg`<path class="vsc-coverage" transform="translate(${cx},${cy})"
        d="${sectorPath(radius, sprinkler.arc, sprinkler.heading)}" fill="#8ed4ec" fill-opacity=".10"
        stroke="#c4f3ff" stroke-opacity=".24" stroke-width="${radius * 0.009}" pointer-events="none"></path>`);
    }
    if (openZones.has(sprinkler.zone) || index === options.previewHead) {
      const anim = sprinklerAnimation(sprinkler, index);
      waterTemplates.push(renderWater(sprinkler, radius, cx, cy, color, anim, index));
      animationCss += anim.css;
    }
  });

  const dripTemplates = config.drip_lines.map((line) => {
    const points = line.points.map(([x, y]) => {
      const { cx, cy } = toCanvas(x, y, canvas);
      return `${cx},${cy}`;
    });
    const isOpen = openZones.has(line.zone);
    const width = (line.width * canvas.width) / 100;
    const color = zoneColor.get(line.zone) ?? "#ffffff";

    return svg`
      <g stroke-linecap="round" stroke-linejoin="round">
        <polyline data-drip-trace data-zone="${line.zone}" points="${points.join(" ")}" fill="none" stroke="${color}" stroke-opacity="0.65" stroke-width="${width}"></polyline>
        ${
          isOpen
            ? svg`<polyline data-drip-flow stroke-linecap="butt" class="${DRIP_FLOW_CLASS}" points="${points.join(" ")}" fill="none" stroke="${color}" stroke-width="${width}"></polyline>`
            : svg``
        }
      </g>
    `;
  });

  return svg`
    <svg viewBox="0 0 ${canvas.width} ${canvas.height}" xmlns="http://www.w3.org/2000/svg">
      <image href="${config.image}" x="0" y="0" width="${canvas.width}" height="${canvas.height}" preserveAspectRatio="none"></image>
      <style>${renderStyle(animationCss, strokeWidth)}</style>
      <defs>
        <linearGradient id="vsc-stream" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="-100">
          <stop stop-color="#edfcff" stop-opacity=".9"></stop>
          <stop offset=".48" stop-color="#b4e6f5" stop-opacity=".55"></stop>
          <stop offset=".92" stop-color="#d4f4ff" stop-opacity="0"></stop>
        </linearGradient>
        <linearGradient id="vsc-drop" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="-100">
          <stop stop-color="white" stop-opacity=".18"></stop>
          <stop offset=".7" stop-color="#edfbff" stop-opacity=".95"></stop>
          <stop offset="1" stop-color="#e1f6ff" stop-opacity=".42"></stop>
        </linearGradient>
      </defs>
      <g class="vsc-footprints">${footprints}</g>
      <g class="vsc-drip-lines">${dripTemplates}</g>
      <g class="vsc-water">${waterTemplates}</g>
      <g class="vsc-heads">${headTemplates}</g>
    </svg>
  `;
}
