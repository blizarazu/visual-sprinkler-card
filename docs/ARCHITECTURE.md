# Visual Sprinkler Card architecture

## Configuration

Home Assistant stores the card's configuration in the dashboard. The schema and defaults live in [`src/model/config.ts`](../src/model/config.ts) and the types in [`src/types.ts`](../src/types.ts). Both the card and the editor pass incoming configuration through `parseConfig()`. The schema defaults to version 1. See the [YAML reference and fictional example](../README.md#yaml-reference).

Coordinates are percentages of the canvas. Horizontal and vertical positions scale with their respective dimensions, while sprinkler radius scales with the canvas width on both axes to preserve circular coverage. Sprinklers and drip runs reference zones by entity ID. Changing a zone's entity through the editor updates its references.

## Rendering and animation

[`renderPlan()`](../src/render/plan.ts) builds the shared SVG template from the configuration and the set of open zones. It draws the background image, drip traces, active water, head markers, and optional coverage. The canvas dimensions set the SVG viewBox. Marker sizes and stroke widths scale with the canvas width.

The dashboard renders the SVG and zone controls inside a themed `ha-card`. For each mapped zone, a transparent button provides a keyboard target over its first sprinkler or over a middle segment of its first drip line. Pointer clicks on the visible sprinkler icons and drip traces use the same zone action. The legend displays names and states below the plan. Zones without a map position retain their legend buttons when the legend is disabled.

The editor nests the shared SVG in a viewport with the same viewBox and adds selection outlines, drag handles, and hit targets. Pointer coordinates from the editor convert to percentages before they are stored.

[`src/render/animation.ts`](../src/render/animation.ts) generates the CSS keyframes for each open sprinkler. A partial rotor sweeps back and forth with easing and a full-turn rotor spins continuously. Spray heads pulse opacity. Active drip runs animate the offset of dashes along the tubing. The reduced-motion styles replace these effects with static visuals. See [Sprinklers](../README.md#sprinklers) for the duration formulas.

## Home Assistant integration

- [`src/visual-sprinkler-card.ts`](../src/visual-sprinkler-card.ts) registers the custom elements and the dashboard card picker entry.
- [`src/card.ts`](../src/card.ts) reads the zone states from `hass.states`. States of `open` or `on` are treated as watering. A click on a head or zone button invokes the zone control. Valves use `valve.open_valve` or `valve.close_valve`. Switches and input booleans use their domain’s `turn_on` and `turn_off` services. The starter configuration uses an illustrated example plan and adds any `valve` entities provided by Home Assistant.
- [`src/editor/editor.ts`](../src/editor/editor.ts) manages image setup, collapsible zone panels, and the shared irrigation tools and inspector. Configuration edits emit `config-changed` so Home Assistant can save them. The preview marks zones open only in the editor's renderer.
- [`src/ha/image-upload.ts`](../src/ha/image-upload.ts) sends the original file to the same-origin `POST /api/image/upload` endpoint using the current Home Assistant session. The response supplies the image ID for the saved URL. The editor updates `canvas` when it can decode the file's natural dimensions. See [Image privacy](../README.md#image-privacy) for how Home Assistant serves uploaded images.

## Build and verification

Rollup produces a single JavaScript module with the Lit runtime, TypeScript helpers and selected Material Design Icons bundled. The local harness uses mock Home Assistant entities and an illustrated SVG plan. The README example uses a generated garden image in Home Assistant. The release workflow publishes the JavaScript module as the sole release asset.

The Vitest suite covers configuration parsing, geometry, animation, SVG output, dashboard interactions, editor and canvas behavior, and image uploads. See [Contributing](../CONTRIBUTING.md) for the local harness and release procedure.
