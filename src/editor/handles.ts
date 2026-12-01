import { headMarkerRadius, sweepLimits, toCanvas } from "../model/geometry";
import type { Canvas, Point, SprinklerConfig } from "../types";

type HitArea = { center: Point; radius: number };

function distance([x, y]: Point, [otherX, otherY]: Point): number {
  return Math.hypot(x - otherX, y - otherY);
}

function pointAt([x, y]: Point, heading: number, radius: number): Point {
  const radians = (heading * Math.PI) / 180;
  return [x + radius * Math.sin(radians), y - radius * Math.cos(radians)];
}

function inside([x, y]: Point, { width, height }: Canvas, padding: number): Point {
  return [
    Math.min(width - padding, Math.max(padding, x)),
    Math.min(height - padding, Math.max(padding, y)),
  ];
}

/** Place the handle near its bearing, inside the plan and away from other targets. */
function placeHandle(
  tip: Point,
  canvas: Canvas,
  radius: number,
  occupied: HitArea[],
  direction: number,
): Point {
  const [x, y] = inside(tip, canvas, radius);
  const clearance = (point: Point) =>
    Math.min(...occupied.map((area) => distance(point, area.center) - area.radius - radius));
  let best: Point = [x, y];
  let bestClearance = clearance(best);
  if (bestClearance >= 0) return best;

  const offsets = [
    [0, direction],
    [1, 0],
    [-1, 0],
    [0, -direction],
    [1, direction],
    [-1, direction],
    [1, -direction],
    [-1, -direction],
  ];
  for (let ring = 1; ring <= 6; ring++) {
    for (const [dx, dy] of offsets) {
      const step = radius * ring;
      const point = inside([x + dx * step, y + dy * step], canvas, radius);
      const room = clearance(point);
      if (room >= 0) return point;
      if (room > bestClearance) {
        best = point;
        bestClearance = room;
      }
    }
  }
  return best;
}

export function sprinklerHandles(head: SprinklerConfig, canvas: Canvas, knob: number) {
  const { cx, cy } = toCanvas(head.x, head.y, canvas);
  const center: Point = [cx, cy];
  const radius = (head.radius * canvas.width) / 100;
  const hitRadius = knob * 1.7;
  const occupied: HitArea[] = [{ center, radius: headMarkerRadius(canvas) * 2.5 }];

  const reachAnchor = pointAt(center, head.heading, radius);
  const reach = placeHandle(reachAnchor, canvas, hitRadius, occupied, -1);
  occupied.push({ center: reach, radius: hitRadius });

  const limits = sweepLimits(head.arc, head.heading);
  const sweepHandle = (heading: number, fraction: number, direction: number) => {
    const tip = pointAt(center, heading, radius * fraction);
    const point = placeHandle(tip, canvas, hitRadius, occupied, direction);
    occupied.push({ center: point, radius: hitRadius });
    // The visible handle can move to avoid a collision. Continue dragging
    // from the true bearing with a lever long enough to control comfortably.
    const anchor = pointAt(center, heading, Math.max(distance(point, center), hitRadius));
    return { point, anchor, heading };
  };
  return {
    reach: { point: reach, anchor: reachAnchor },
    start: sweepHandle(limits.start, 0.55, -1),
    end: sweepHandle(limits.end, 1, 1),
    hitRadius,
  };
}
