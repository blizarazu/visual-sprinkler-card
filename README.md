# Visual Sprinkler Card

![Visual Sprinkler Card icon showing a sprinkler watering grass](docs/icon.png)

A dashboard card for Home Assistant that shows sprinkler heads and drip lines on a garden photo or plan. It animates sprinklers and drip lines as their zones report watering. The visual editor lets you place heads, set their reach and direction, and draw drip lines.

![Home Assistant dashboard with two sprinklers at the upper corners of the lawn, one at the lower edge, and drip lines along the border and planting beds](docs/demo.png)

The screenshots show the [example configuration](#example) running in Home Assistant 2026.11.2 with test entities and a [generated image of a fictional garden](docs/demo-garden.webp).

<!-- ha-marketplace:exclude-start -->

## Installation

[![Open Visual Sprinkler Card in My Home Assistant](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=blizarazu&repository=visual-sprinkler-card&category=plugin)

Open the card with the button above, then select **Install** in the Marketplace or **Download** in HACS. You can also follow the steps below.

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
3. On the **Zones** tab, add an entity for each irrigation zone and expand its row to set a name and color. Use **Show zone legend on dashboard** to control whether mapped zones also appear below the plan. Zones without a sprinkler or drip line always appear there.
4. On the **Irrigation** tab, choose a zone and select **Add sprinkler** or **Draw drip line**. Select an existing sprinkler or line on the plan to see its settings. Drag a head to move it, the white handle to change its reach and heading, or the play and flag handles to change the start and end bearings.
5. For drip irrigation, set the thickness and trace the run. Click **Finish line**, double-click, or press Enter to save it. Select a saved line to change its thickness or move its points.
6. On the **Image** tab, choose a card theme and whether to show the coverage or a button that toggles it. The card inherits the dashboard theme by default.

**Simulate watering** previews all zones or one selected zone while you edit, without operating any devices. The selected sprinkler can also be previewed on its own. Delete or Backspace removes the selected sprinkler or line, or undoes a point in a draft. Escape cancels a draft or clears the selection.

On the dashboard, tap a sprinkler icon, a drip line or a zone button to start or stop that zone through Home Assistant. Use Tab to focus a zone control and Enter or Space to activate it. The legend shows each zone's name and state. The card displays watering while the entity reports `open` or `on`. Inactive drip lines remain visible. With reduced motion enabled, the card shows active irrigation with static graphics.

![Home Assistant card editor with the lower sprinkler selected and its 180° coverage arc shown](docs/demo-editor.png)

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

The upper lawn zone has two blue rotors with 90° arcs aimed inward from the upper corners. The lower lawn zone has a yellow fixed spray with a 180° arc facing up from the center of the lower edge. The drip zone follows the left and upper borders and includes a run in each planting bed.

1. Copy the [demo garden image](docs/demo-garden.webp) to your Home Assistant `www` directory as `demo-garden.webp`. Restart Home Assistant if you just created `www`.
2. Create three **Toggle** helpers named **Demo Lawn**, **Demo Border**, and **Demo Beds**. If their entity IDs differ from the example, update the IDs in `zones` and the matching references in `sprinklers` and `drip_lines`. See [Home Assistant's Toggle helper guide](https://www.home-assistant.io/integrations/input_boolean/#configuration).
3. In the card editor, select **Show code editor** and paste the YAML below. Save the card and turn on the test zones from the plan or the legend to see the watering animations. If you use your own image, update the canvas dimensions and adjust the sprinkler and drip positions to match it.

```yaml
type: custom:visual-sprinkler-card
version: 1
image: /local/demo-garden.webp
canvas:
  width: 1448
  height: 1086
show_coverage: true
show_coverage_button: true
zones:
  - entity: input_boolean.demo_lawn
    name: Upper lawn
    color: "#78dfff"
  - entity: input_boolean.demo_border
    name: Lower lawn
    color: "#ffd275"
  - entity: input_boolean.demo_beds
    name: Drip irrigation
    color: "#ebc7ff"
sprinklers:
  - zone: input_boolean.demo_lawn
    x: 8.4
    y: 15.2
    radius: 36.5
    arc: 90
    heading: 135
    type: rotor
    speed: 56
    beam: 10
  - zone: input_boolean.demo_lawn
    x: 68.4
    y: 15.2
    radius: 36.5
    arc: 90
    heading: 225
    type: rotor
    speed: 52
    beam: 11
  - zone: input_boolean.demo_border
    x: 37.5
    y: 97.5
    radius: 31.7
    arc: 180
    heading: 0
    type: spray
drip_lines:
  - zone: input_boolean.demo_beds
    width: 0.6
    points: [[75, 23], [92, 23], [92, 33], [76, 33]]
  - zone: input_boolean.demo_beds
    width: 0.6
    points: [[75, 48], [93, 48], [93, 59], [76, 59]]
  - zone: input_boolean.demo_beds
    width: 0.6
    points:
      - [4.4, 94]
      - [4.8, 75]
      - [4.6, 57]
      - [4.2, 38]
      - [4.5, 20]
      - [5.5, 8]
      - [15, 8.5]
      - [30, 8]
      - [49, 8.5]
      - [69, 8]
      - [83, 8.5]
      - [96, 8]
```

## Support and license

Report card bugs in [GitHub Issues](https://github.com/blizarazu/visual-sprinkler-card/issues). Include your card and Home Assistant versions and a minimal example with fictional entity IDs and geometry. See [Contributing](CONTRIBUTING.md) to run the demo and checks.

Visual Sprinkler Card is available under the [MIT License](LICENSE). See the [third-party notices](THIRD_PARTY_NOTICES) for the dependencies in the JavaScript bundle.
