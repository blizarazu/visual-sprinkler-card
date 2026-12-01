# Visual Sprinkler Card

A dashboard card for Home Assistant that shows sprinkler heads and drip lines on a garden photo or plan. It animates sprinklers and drip lines as their zones report watering. The visual editor lets you place heads, set their reach and direction, and draw drip lines.

![Home Assistant dashboard showing active sprinklers and drip lines over a garden image](docs/demo.png)

The screenshots were captured in Home Assistant 2026.11.2 with test entities and a [generated image of a fictional garden](docs/demo-garden.webp).

## Installation

<!-- ha-marketplace:exclude-start -->

### Home Assistant Marketplace (2026.11 and later)

1. Open **Settings > Marketplace** and select **Add from link**.
2. Enter `blizarazu/visual-sprinkler-card` and select **Add**. Connect GitHub if prompted. If asked to choose a type, select **Dashboard**.
3. Open **Visual Sprinkler Card** and select **Install**.
4. Reload your browser. If the install dialog asks you to restart Home Assistant or add the resource to your YAML configuration, follow the instructions in the dialog first.

### HACS on older Home Assistant versions

The package declares Home Assistant 2026.8.0 as its minimum version. If you already use HACS on Home Assistant 2026.8 through 2026.10, open **HACS > ⋮ > Custom repositories**, add `blizarazu/visual-sprinkler-card` as a **Dashboard** repository, then open its entry and select **Download**. Reload the browser after the resource is registered. See the [HACS custom repository guide](https://www.hacs.xyz/docs/faq/custom_repositories/).

### Manual installation

1. Download the `visual-sprinkler-card.js` asset from [GitHub Releases](https://github.com/blizarazu/visual-sprinkler-card/releases) and copy it to the `www` directory in your Home Assistant configuration folder.
2. Open **Settings > Dashboards > ⋮ > Resources** and add `/local/visual-sprinkler-card.js` as a **JavaScript module**. Enable **Advanced mode** in your Home Assistant user profile if the Resources menu is hidden.
3. If you set `lovelace.resource_mode: yaml` in `configuration.yaml`, add an entry with `url: /local/visual-sprinkler-card.js` and `type: module` to `lovelace.resources`. For a Marketplace or HACS installation in YAML resource mode, use the URL that matches the installed file. Marketplace uses `/local/community/visual-sprinkler-card/visual-sprinkler-card.js`. HACS uses `/hacsfiles/visual-sprinkler-card/visual-sprinkler-card.js`. See [Register resources](https://contributors.home-assistant.io/frontend/custom-ui/resources/).
4. If you just created `www` manually, restart Home Assistant. If you edited the YAML resource list, run the `lovelace.reload_resources` action or restart Home Assistant. Reload your browser to load the card.

<!-- ha-marketplace:exclude-end -->

## Using the card

1. Edit a dashboard, select **Add card**, and search for **Visual Sprinkler Card**. In YAML, use `type: custom:visual-sprinkler-card`.
2. On the **Image** tab, upload a JPEG, PNG or GIF, or enter an image URL. The editor reads the image dimensions when it can decode the file. On a top-down photo or scale plan, select **Calibrate scale**, mark two points, enter the distance between them in metres, and select **Save scale**. Replacing the image clears the calibration.
3. On the **Zones** tab, add an entity for each irrigation zone and expand its row to set a name and color. The dashboard can show a grid of zone controls below the plan.
4. On the **Irrigation** tab, choose a zone and select **Add sprinkler** or **Draw drip line**. Select an existing sprinkler or line on the plan to see its settings. Drag a head to move it, the white handle to change its reach and heading, or the play and flag handles to change the start and end bearings.
5. For drip irrigation, set the thickness and trace the run. Click **Finish line**, double-click, or press Enter to save it. Select a saved line to change its thickness or move its points.
6. On the **Image** tab, choose a card theme and whether to show the coverage or a button that toggles it. The card inherits the dashboard theme by default.

**Simulate watering** previews all zones or one selected zone while you edit, without operating any devices. The selected sprinkler can also be previewed on its own. Delete or Backspace removes the selected sprinkler or line, or undoes a point in a draft. Escape cancels a draft or clears the selection.

On the dashboard, tap a sprinkler marker, a drip trace or a zone button to start or stop its zone through Home Assistant. The card displays watering while the entity reports `open` or `on`. Inactive drip lines remain visible. With reduced motion enabled, the card shows active irrigation with static graphics.

![Home Assistant card editor with the Irrigation tab open and a sprinkler selected](docs/demo-editor.png)

### Image privacy

The editor uploads the original file to your Home Assistant instance. Home Assistant serves the uploaded image without requiring login for anyone who can reach the instance and knows the image URL. The original can contain metadata such as GPS coordinates. Remove sensitive details and metadata from the file before uploading and keep its URL out of public configuration examples and issue reports. If you configure a URL on another host, dashboard viewers' browsers request the image from that host. See the [Home Assistant image upload implementation](https://github.com/home-assistant/core/blob/2026.11.0/homeassistant/components/image_upload/__init__.py).

## YAML reference

| Card field             | Default                    | Description                                                                                                                       |
| ---------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `type`                 | Required by Home Assistant | `custom:visual-sprinkler-card`.                                                                                                   |
| `version`              | `1`                        | Configuration schema version.                                                                                                     |
| `image`                | Required                   | Image URL. Uploads use `/api/image/serve/<id>/original`.                                                                          |
| `canvas`               | Required                   | The image's natural `width` and `height` in pixels. Both must be positive finite numbers. They determine the plan's aspect ratio. |
| `theme`                | Dashboard theme            | Optional named Home Assistant theme.                                                                                              |
| `show_coverage`        | `false`                    | Show sprinkler coverage when the card opens.                                                                                      |
| `show_coverage_button` | `false`                    | Show a button that toggles the coverage overlay.                                                                                  |
| `image_width_m`        | Unset                      | Width in metres of a calibrated plan. Must be a positive finite number.                                                           |
| `show_legend`          | `true`                     | Show zone controls below the plan. Zones without a map position always appear here.                                               |
| `zones`                | `[]`                       | List of zone definitions.                                                                                                         |
| `sprinklers`           | `[]`                       | List of sprinkler heads.                                                                                                          |
| `drip_lines`           | `[]`                       | List of drip tubing runs.                                                                                                         |

### Zones

| Field    | Default                      | Description                                                               |
| -------- | ---------------------------- | ------------------------------------------------------------------------- |
| `entity` | Required                     | ID of a `valve`, `switch`, or `input_boolean` entity used for irrigation. |
| `name`   | Entity's friendly name or ID | Zone label on the dashboard and in the editor.                            |
| `color`  | Built-in palette             | Display color, for example `"#68DBFF"`.                                   |

### Sprinklers

| Field     | Default  | Description                                                                                                |
| --------- | -------- | ---------------------------------------------------------------------------------------------------------- |
| `zone`    | Required | Entity ID that matches a zone in `zones`.                                                                  |
| `x`, `y`  | `0`      | Position as percentages of the canvas width and height, measured from the top left. Clamped to 0–100.      |
| `radius`  | `0.5`    | Reach as a percentage of the canvas width. Clamped to 0.5–100.                                             |
| `type`    | `rotor`  | `rotor` sweeps a beam. `spray` pulses the opacity of a fixed sector.                                       |
| `arc`     | `360`    | Coverage angle in degrees, clamped to 1–360. A full turn is 360°.                                          |
| `heading` | `0`      | Bearing of the center of the arc, measured clockwise from the top of the image and wrapped to a full turn. |
| `speed`   | `6`      | Rotor speed parameter in degrees per second, floored at 1.                                                 |
| `beam`    | `6`      | Rotor beam width in degrees, clamped to 1–360. The rendered jet is at most half the coverage angle.        |
| `blur`    | `5`      | Standard deviation of the SVG Gaussian blur in viewBox units, floored at 0.                                |

Partial rotors move back and forth with easing over `2 × max(6, arc − effective jet width) / speed` seconds per cycle. Full-turn rotors spin continuously with a `360 / speed`-second cycle. Both cycles have a 1.5-second minimum.

### Drip lines

Each run has a `zone` that matches a declared zone entity and a `points` list of `[x, y]` pairs measured as percentages of the canvas width and height. Coordinates are clamped to 0–100. The card skips runs with fewer than two valid points. You can define multiple runs for a zone. Set the optional `width` as a percentage of the plan width, between 0.1 and 4. It defaults to 0.8.

### Example

This configuration uses a fictional plan and entity IDs. To reproduce the example, copy [the demo plan](dev/demo-plan.svg) to your Home Assistant `www` directory as `demo-plan.svg` and replace the example entity IDs in both the zone definitions and their references. If you use your own image, update the canvas dimensions and adjust the sprinkler and drip positions to match it.

```yaml
type: custom:visual-sprinkler-card
image: /local/demo-plan.svg
canvas:
  width: 800
  height: 500
zones:
  - entity: valve.demo_lawn
    name: Lawn
    color: "#68DBFF"
  - entity: valve.demo_border
    name: Border
    color: "#F9D778"
  - entity: valve.demo_beds
    name: Planting beds
    color: "#E2B9FF"
sprinklers:
  - zone: valve.demo_lawn
    x: 17
    y: 25
    radius: 34
    arc: 105
    heading: 120
    type: rotor
  - zone: valve.demo_border
    x: 57
    y: 69
    radius: 29
    arc: 92
    heading: 312
    type: spray
drip_lines:
  - zone: valve.demo_beds
    points: [[81, 19], [81, 38], [89, 38], [89, 19]]
  - zone: valve.demo_beds
    points: [[81, 59], [81, 78], [89, 78], [89, 59]]
```

## Support and license

Report card bugs in [GitHub Issues](https://github.com/blizarazu/visual-sprinkler-card/issues). Include your card and Home Assistant versions and a minimal example with fictional entity IDs and geometry. See [Contributing](CONTRIBUTING.md) to run the demo and checks.

Visual Sprinkler Card is available under the [MIT License](LICENSE). See the [third-party notices](THIRD_PARTY_NOTICES) for the dependencies in the JavaScript bundle.
