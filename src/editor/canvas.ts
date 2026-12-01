import { mdiFlagCheckered, mdiPlay } from "@mdi/js";
import { LitElement, css, html, nothing, svg, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { english, type Translate } from "../i18n";
import { DRIP_WIDTH, SPRINKLER_DEFAULTS } from "../model/config";
import {
  headMarkerRadius,
  headingFromDelta,
  lineWeight,
  normalizeAngle,
  sectorPath,
  sweepFromLimits,
  sweepLimits,
  toCanvas,
} from "../model/geometry";
import { renderPlan } from "../render/plan";
import { sprinklerHandles } from "./handles";
import type { Canvas, CardConfig, DripLineConfig, Point, SprinklerConfig } from "../types";

export type Tool = "select" | "sprinkler" | "drip" | "calibrate";

export type Selection =
  { kind: "sprinkler"; index: number } | { kind: "drip"; index: number } | null;

const NEW_SPRINKLER_DEFAULTS = {
  radius: 15,
  type: "rotor" as const,
  ...SPRINKLER_DEFAULTS,
};

const round2 = (value: number) => Number(value.toFixed(2));
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

type SprinklerDrag = {
  kind: "move" | "handle" | "start" | "end";
  index: number;
  original: SprinklerConfig;
  value: SprinklerConfig;
  offset: Point;
  grab: Point;
};

type VertexDrag = {
  kind: "vertex";
  index: number;
  vertex: number;
  original: DripLineConfig;
  value: DripLineConfig;
};

@customElement("visual-sprinkler-canvas")
export class VisualSprinklerCanvas extends LitElement {
  static styles = css`
    :host {
      display: block;
    }
    :host > svg {
      display: block;
      width: 100%;
      height: auto;
      user-select: none;
      background: var(--secondary-background-color, #e3e9e4);
      border-radius: 8px;
    }
    :host > svg.editing {
      touch-action: none;
    }
    svg:focus-visible {
      outline: 2px solid var(--primary-color, #007fa5);
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-block-start: 8px;
    }
    button {
      color: var(--primary-text-color, #182422);
      background: var(--secondary-background-color, #e3e9e4);
      border: 1px solid var(--divider-color, #aab6ae);
      border-radius: 8px;
      padding: 6px 10px;
      min-height: 40px;
      font: inherit;
    }
    button:disabled {
      opacity: 0.55;
    }
  `;

  @property({ attribute: false })
  config!: CardConfig;

  @property({ attribute: false })
  tool: Tool = "select";

  @property({ attribute: false })
  activeZone = "";

  @property({ attribute: false })
  dripWidth: number = DRIP_WIDTH.default;

  @property({ attribute: false })
  previewSelected = false;

  @property({ attribute: false })
  editable = true;

  @property({ attribute: false })
  newSweep?: Pick<SprinklerConfig, "arc" | "heading">;

  @property({ attribute: false })
  selection: Selection = null;

  @property({ attribute: false })
  preview = false;

  @property({ attribute: false })
  previewZone = "";

  @property({ attribute: false })
  coverage = false;

  @property({ attribute: false })
  measuring: Point[] = [];

  @property({ attribute: false })
  t: Translate = english;

  @state()
  private _drag: SprinklerDrag | VertexDrag | null = null;

  @state()
  private _draft: DripLineConfig | null = null;

  @state()
  private _viewportWidth = 0;

  private _resizeObserver?: ResizeObserver;

  connectedCallback(): void {
    super.connectedCallback();
    if (typeof ResizeObserver !== "undefined") {
      this._resizeObserver = new ResizeObserver(([entry]) => {
        this._viewportWidth = entry.contentRect.width;
      });
      this._resizeObserver.observe(this);
    }
  }

  disconnectedCallback(): void {
    this._resizeObserver?.disconnect();
    this._drag = null;
    super.disconnectedCallback();
  }

  protected willUpdate(changed: PropertyValues): void {
    if (this._draft && !this.config.zones.some((zone) => zone.entity === this._draft!.zone)) {
      this._draft = null;
    }
    if (changed.has("tool") || changed.has("editable")) {
      this._drag = null;
    }
  }

  private _emit(config: CardConfig): void {
    this.dispatchEvent(
      new CustomEvent("plan-changed", { detail: config, bubbles: true, composed: true }),
    );
  }

  private _select(selection: Selection): void {
    this.selection = selection;
    this.dispatchEvent(
      new CustomEvent("selection-changed", { detail: selection, bubbles: true, composed: true }),
    );
  }

  private _effectiveConfig(): CardConfig {
    const drag = this._drag;
    if (!drag) {
      return this.config;
    }
    if (drag.kind === "vertex") {
      return {
        ...this.config,
        drip_lines: this.config.drip_lines.map((line, i) => (i === drag.index ? drag.value : line)),
      };
    }
    return {
      ...this.config,
      sprinklers: this.config.sprinklers.map((head, i) => (i === drag.index ? drag.value : head)),
    };
  }

  private _pointerPosition(ev: PointerEvent): Point {
    const rect = (ev.currentTarget as SVGSVGElement).getBoundingClientRect();
    return [
      clamp(((ev.clientX - rect.left) / rect.width) * 100, 0, 100),
      clamp(((ev.clientY - rect.top) / rect.height) * 100, 0, 100),
    ];
  }

  private _addDripPoint(point: Point): void {
    if (!this._draft) {
      this._select(null);
    }
    const draft = this._draft ?? { zone: this.activeZone, points: [] };
    this._draft = { ...draft, width: this.dripWidth, points: [...draft.points, point] };
  }

  private _undoDripPoint(): void {
    if (this._draft) {
      const points = this._draft.points.slice(0, -1);
      this._draft = points.length ? { ...this._draft, points } : null;
    }
  }

  private _finishDrip(): void {
    const draft = this._draft;
    if (!draft || draft.points.length < 2) {
      return;
    }
    this._draft = null;
    const index = this.config.drip_lines.length;
    this._emit({
      ...this.config,
      drip_lines: [...this.config.drip_lines, { ...draft, width: this.dripWidth }],
    });
    this._select({ kind: "drip", index });
  }

  private _deleteSelection(): void {
    if (!this.selection) {
      return;
    }
    const { kind, index } = this.selection;
    const key = kind === "sprinkler" ? "sprinklers" : "drip_lines";
    this._emit({ ...this.config, [key]: this.config[key].filter((_, i) => i !== index) });
    this._select(null);
  }

  private _onPointerDown(ev: PointerEvent): void {
    if (
      (!this.editable && this.tool !== "calibrate") ||
      this._drag ||
      ev.button > 0 ||
      ev.isPrimary === false
    ) {
      return;
    }
    const surface = ev.currentTarget as SVGSVGElement;
    const point = this._pointerPosition(ev);
    if (!point.every(Number.isFinite)) {
      return;
    }
    const [x, y] = point;
    const target = ev.target instanceof Element ? ev.target : null;
    const handle = target?.closest("[data-vsc-handle], [data-vsc-head], [data-vsc-arc]");
    const vertex = target?.closest("[data-vsc-vertex]");
    const line = target?.closest("[data-vsc-drip]");

    surface.focus({ preventScroll: true });

    if (this.tool === "calibrate") {
      this.dispatchEvent(new CustomEvent("scale-point", { detail: point }));
      return;
    }
    if (this.tool === "drip" && this._draft) {
      this._addDripPoint(point);
      return;
    }
    if (handle) {
      const index = Number(
        handle.getAttribute("data-vsc-handle") ??
          handle.getAttribute("data-vsc-head") ??
          handle.getAttribute("data-index"),
      );
      const head = this.config.sprinklers[index];
      if (head) {
        const edge = handle.getAttribute("data-vsc-arc");
        const kind =
          edge === "start" || edge === "end"
            ? edge
            : handle.hasAttribute("data-vsc-handle")
              ? "handle"
              : "move";
        this._select({ kind: "sprinkler", index });
        let offset: Point = [head.x - x, head.y - y];
        if (kind !== "move") {
          const { canvas } = this.config;
          const controls = sprinklerHandles(head, canvas, this._handleSize(canvas));
          const { anchor } = kind === "handle" ? controls.reach : controls[kind];
          const cursor = toCanvas(x, y, canvas);
          offset = [anchor[0] - cursor.cx, anchor[1] - cursor.cy];
        }
        this._drag = { kind, index, original: head, value: head, offset, grab: point };
        surface.setPointerCapture?.(ev.pointerId);
        ev.preventDefault();
      }
      return;
    }
    if (vertex && this.selection?.kind === "drip") {
      const { index } = this.selection;
      const original = this.config.drip_lines[index];
      this._drag = {
        kind: "vertex",
        index,
        vertex: Number(vertex.getAttribute("data-vsc-vertex")),
        original,
        value: original,
      };
      surface.setPointerCapture?.(ev.pointerId);
      ev.preventDefault();
      return;
    }
    if (line) {
      this._select({ kind: "drip", index: Number(line.getAttribute("data-vsc-drip")) });
      return;
    }
    if (this.tool === "sprinkler" && this.activeZone) {
      const head = { zone: this.activeZone, x, y, ...NEW_SPRINKLER_DEFAULTS, ...this.newSweep };
      const index = this.config.sprinklers.length;
      this._emit({ ...this.config, sprinklers: [...this.config.sprinklers, head] });
      this._select({ kind: "sprinkler", index });
    } else if (this.tool === "drip" && this.activeZone) {
      this._addDripPoint(point);
    } else {
      this._select(null);
    }
  }

  private _onPointerMove(ev: PointerEvent): void {
    const drag = this._drag;
    if (!drag || ev.isPrimary === false) {
      return;
    }
    const [x, y] = this._pointerPosition(ev);
    if (drag.kind === "vertex") {
      const points = drag.original.points.map((point, i): Point =>
        i === drag.vertex ? [round2(x), round2(y)] : point,
      );
      this._drag = { ...drag, value: { ...drag.original, points } };
      return;
    }

    const head = drag.original;
    if (x === drag.grab[0] && y === drag.grab[1]) {
      this._drag = { ...drag, value: head };
      return;
    }
    let value: SprinklerConfig;
    if (drag.kind === "move") {
      value = {
        ...head,
        x: clamp(x + drag.offset[0], 0, 100),
        y: clamp(y + drag.offset[1], 0, 100),
      };
    } else {
      const { canvas } = this.config;
      const dx = ((x - head.x) / 100) * canvas.width + drag.offset[0];
      const dy = ((y - head.y) / 100) * canvas.height + drag.offset[1];
      const heading = headingFromDelta(dx, dy);
      if (drag.kind === "handle") {
        const radius = clamp((Math.hypot(dx, dy) / canvas.width) * 100, 0.5, 100);
        value = { ...head, radius, heading };
      } else {
        if (Math.hypot(dx, dy) < this._handleSize(canvas)) return;
        const limits = sweepLimits(head.arc, head.heading);
        const start = drag.kind === "start" ? heading : limits.start;
        const end = drag.kind === "end" ? heading : limits.end;
        const sweep = sweepFromLimits(start, end);
        value = { ...head, arc: round2(sweep.arc), heading: normalizeAngle(round2(sweep.heading)) };
      }
    }
    this._drag = { ...drag, value };
  }

  private _onPointerUp(ev: PointerEvent): void {
    const drag = this._drag;
    if (!drag || ev.isPrimary === false) {
      return;
    }
    this._drag = null;
    (ev.currentTarget as SVGSVGElement).releasePointerCapture?.(ev.pointerId);
    if (drag.kind === "vertex") {
      const [x, y] = drag.value.points[drag.vertex];
      const [startX, startY] = drag.original.points[drag.vertex];
      if (this.config.drip_lines[drag.index] === drag.original && (x !== startX || y !== startY)) {
        this._emit({
          ...this.config,
          drip_lines: this.config.drip_lines.map((line, i) =>
            i === drag.index ? drag.value : line,
          ),
        });
      }
    } else {
      const { x, y, radius, heading, arc } = drag.value;
      const original = drag.original;
      if (
        this.config.sprinklers[drag.index] === original &&
        (x !== original.x ||
          y !== original.y ||
          radius !== original.radius ||
          heading !== original.heading ||
          arc !== original.arc)
      ) {
        this._emit({
          ...this.config,
          sprinklers: this.config.sprinklers.map((head, i) =>
            i === drag.index ? drag.value : head,
          ),
        });
      }
    }
  }

  private _onDoubleClick(): void {
    if (this.editable && this.tool === "drip" && this._draft) {
      this._undoDripPoint();
      this._finishDrip();
    }
  }

  handleShortcuts(ev: KeyboardEvent): void {
    if (!this.editable || this.tool === "calibrate") {
      return;
    }
    const drawing = this.tool === "drip" && this._draft;
    if (ev.key === "Enter" && drawing) {
      this._finishDrip();
    } else if (ev.key === "Escape") {
      if (drawing) {
        this._draft = null;
      } else if (this.selection) {
        this._select(null);
      } else {
        return;
      }
    } else if (ev.key === "Delete" || ev.key === "Backspace") {
      if (drawing) {
        this._undoDripPoint();
      } else if (this.selection) {
        this._deleteSelection();
      } else {
        return;
      }
    } else {
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
  }

  private _coverage(config: CardConfig, head: SprinklerConfig) {
    const { canvas } = config;
    const { cx, cy } = toCanvas(head.x, head.y, canvas);
    const color = config.zones.find((zone) => zone.entity === head.zone)?.color ?? "#fff";
    const path = sectorPath((head.radius / 100) * canvas.width, head.arc, head.heading);
    const width = lineWeight(canvas);
    return svg`
      <path data-vsc-coverage d=${path} transform="translate(${cx} ${cy})" fill=${color} fill-opacity="0.23"
        stroke=${color} stroke-width=${width} stroke-dasharray="${width * 2} ${width * 2}">
      </path>
    `;
  }

  private _points(points: Point[]): string {
    return points
      .map(([x, y]) => {
        const { cx, cy } = toCanvas(x, y, this.config.canvas);
        return `${cx},${cy}`;
      })
      .join(" ");
  }

  private _handleSize(canvas: Canvas): number {
    const scale = this._viewportWidth > 0 ? canvas.width / this._viewportWidth : 1;
    return Math.min(
      Math.max(headMarkerRadius(canvas) * 1.5, 8 * scale),
      Math.min(canvas.width, canvas.height) / 12,
    );
  }

  private _selectionOverlay(config: CardConfig) {
    const selection = this.selection;
    if (!this.editable || (this.tool === "drip" && this._draft) || !selection) {
      return nothing;
    }
    const { canvas } = config;
    const unit = lineWeight(canvas);
    const knob = headMarkerRadius(canvas) * 1.5;
    if (selection.kind === "drip") {
      const line = config.drip_lines[selection.index];
      return line
        ? svg`
        <g class="vsc-selection">
          <polyline points=${this._points(line.points)} fill="none" stroke="#fff"
            stroke-width=${unit * 2} pointer-events="none"></polyline>
          ${line.points.map(([x, y], index) => {
            const { cx, cy } = toCanvas(x, y, canvas);
            return svg`<circle data-vsc-vertex=${index} cx=${cx} cy=${cy} r=${knob} fill="#fff"
              stroke="#182422" stroke-width=${unit} style="cursor:move"></circle>`;
          })}
        </g>
      `
        : nothing;
    }

    const head = config.sprinklers[selection.index];
    if (!head) {
      return nothing;
    }
    const { cx, cy } = toCanvas(head.x, head.y, canvas);
    const handleSize = this._handleSize(canvas);
    const controls = sprinklerHandles(head, canvas, handleSize);
    const [hx, hy] = controls.reach.point;
    const [tipX, tipY] = controls.reach.anchor;
    return svg`
      <g class="vsc-selection">
        <g pointer-events="none">
          ${this._coverage(config, head)}
          <line x1=${cx} y1=${cy} x2=${tipX} y2=${tipY} stroke="#fff" stroke-width=${unit}
            stroke-dasharray="${unit * 2} ${unit * 2}"></line>
        </g>
        <circle data-vsc-handle=${selection.index} cx=${hx} cy=${hy} r=${handleSize}
          fill="#fff" stroke="#182422" stroke-width=${round2(unit * 1.5)}
          style="cursor:grab"></circle>
        ${(["start", "end"] as const).map((edge) => {
          const {
            point: [x, y],
            heading,
          } = controls[edge];
          const start = edge === "start";
          const title = start
            ? this.t("Start of sweep", "Inicio del giro")
            : this.t("End of sweep", "Fin del giro");
          return svg`
            <g data-index=${selection.index} data-vsc-arc=${edge} transform="translate(${x},${y})"
              aria-label="${title}: ${heading}°" style="cursor:grab">
              <title>${title}: ${heading}°</title>
              <circle r=${controls.hitRadius} fill="transparent"></circle>
              <circle r=${handleSize} fill=${start ? "#19545e" : "#354d84"} stroke="#fff" stroke-width=${unit}></circle>
              <path d=${start ? mdiPlay : mdiFlagCheckered}
                transform="scale(${handleSize / 12}) translate(-12,-12)" fill="#fff"></path>
            </g>
          `;
        })}
      </g>
    `;
  }

  private _hitTargets(config: CardConfig) {
    const { canvas } = config;
    const radius = headMarkerRadius(canvas) * 2.5;
    return svg`
      <g>
        ${config.drip_lines.map(
          (line, index) => svg`
          <polyline data-vsc-drip=${index} points=${this._points(line.points)} fill="none"
            stroke="transparent" stroke-width=${radius * 2} pointer-events="stroke"></polyline>`,
        )}
        ${config.sprinklers.map((head, index) => {
          const { cx, cy } = toCanvas(head.x, head.y, canvas);
          return svg`<circle data-vsc-head=${index} cx=${cx} cy=${cy} r=${radius}
            fill="transparent" style="cursor:move"></circle>`;
        })}
      </g>
    `;
  }

  private _draftOverlay() {
    const draft = this._draft;
    if (!draft || !this.editable || this.tool !== "drip") {
      return nothing;
    }
    const { canvas } = this.config;
    const color = this.config.zones.find((zone) => zone.entity === draft.zone)?.color ?? "#fff";
    return svg`
      <g pointer-events="none">
        <polyline points=${this._points(draft.points)} stroke=${color} fill="none"
          stroke-width=${(this.dripWidth * canvas.width) / 100}></polyline>
        ${draft.points.map(([x, y]) => {
          const { cx, cy } = toCanvas(x, y, canvas);
          return svg`<circle cx=${cx} cy=${cy} r=${headMarkerRadius(canvas)} fill=${color}
            stroke="#182422" stroke-width=${lineWeight(canvas)}></circle>`;
        })}
      </g>
    `;
  }

  private _scaleOverlay() {
    const { canvas } = this.config;
    const unit = lineWeight(canvas);
    return svg`
      <g pointer-events="none" stroke="#182422" stroke-width=${unit} fill="#fff">
        <polyline points=${this._points(this.measuring)} stroke="#fff" stroke-width=${unit * 2} fill="none"></polyline>
        ${this.measuring.map(([x, y]) => {
          const { cx, cy } = toCanvas(x, y, canvas);
          return svg`<circle cx=${cx} cy=${cy} r=${headMarkerRadius(canvas)}></circle>`;
        })}
      </g>
    `;
  }

  protected render() {
    if (!this.config) {
      return nothing;
    }
    const config = this._effectiveConfig();
    const { canvas } = config;
    const previewZones = this.preview
      ? new Set(
          config.zones
            .filter((zone) => !this.previewZone || zone.entity === this.previewZone)
            .map((zone) => zone.entity),
        )
      : new Set<string>();
    const staticCoverage = this.preview && this.coverage;
    const t = this.t;
    return html`
      <svg
        class=${this.editable || this.tool === "calibrate" ? "editing" : ""}
        viewBox="0 0 ${canvas.width} ${canvas.height}"
        style="aspect-ratio: ${canvas.width} / ${canvas.height}"
        tabindex="0"
        aria-label=${t("Garden plan", "Plano del jardín")}
        @pointerdown=${this._onPointerDown}
        @pointermove=${this._onPointerMove}
        @pointerup=${this._onPointerUp}
        @pointercancel=${() => {
          this._drag = null;
        }}
        @dblclick=${this._onDoubleClick}
        @keydown=${this.handleShortcuts}
      >
        ${renderPlan(config, staticCoverage ? new Set() : previewZones, {
          showCoverage: false,
          previewHead:
            !this.preview &&
            this.editable &&
            this.previewSelected &&
            this.selection?.kind === "sprinkler"
              ? this.selection.index
              : undefined,
        })}
        ${
          staticCoverage
            ? svg`<g pointer-events="none">
          ${config.sprinklers.filter((head) => previewZones.has(head.zone)).map((head) => this._coverage(config, head))}
        </g>`
            : nothing
        }
        ${
          this.tool === "calibrate"
            ? this._scaleOverlay()
            : this.editable
              ? this._hitTargets(config)
              : nothing
        }
        ${this._draftOverlay()} ${this._selectionOverlay(config)}
      </svg>
      ${
        !this.editable
          ? nothing
          : this._draft && this.tool === "drip"
            ? html`
                <div class="actions">
                  <button
                    type="button"
                    ?disabled=${this._draft.points.length < 2}
                    @click=${this._finishDrip}
                  >
                    ${t("Finish line", "Terminar tramo")}
                  </button>
                  <button type="button" @click=${this._undoDripPoint}>
                    ${t("Undo point", "Deshacer punto")}
                  </button>
                  <button
                    type="button"
                    @click=${() => {
                      this._draft = null;
                    }}
                  >
                    ${t("Cancel line", "Cancelar tramo")}
                  </button>
                </div>
              `
            : this.selection
              ? html`
                  <div class="actions">
                    <button type="button" @click=${this._deleteSelection}>
                      ${this.selection.kind === "sprinkler" ? t("Remove sprinkler", "Quitar aspersor") : t("Remove drip line", "Quitar tramo")}
                    </button>
                  </div>
                `
              : nothing
      }
    `;
  }
}
