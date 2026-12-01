# Contributing to Visual Sprinkler Card

Use Node.js 24.15 or later in the Node 24 series and pnpm 11.25.0, as pinned in `package.json`.

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm test
pnpm build
```

The lint command checks `src/`, `test/`, and `dev/` with ESLint and Prettier. Use `pnpm format` to apply formatting to those paths. Vitest runs the test suite with jsdom. Rollup generates `dist/visual-sprinkler-card.js` and compiles the mock to `dev/mock-hass.js`.

## Development harness

After building, start an HTTP server at the repository root. For example, with Python 3 installed:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/dev/`. The harness uses a fictional garden plan and mock entities. Its valve buttons simulate state changes, and its JSON panel shows the current card configuration. Append `?lang=en` or `?lang=es` to choose the demo language. To rebuild after source changes, run `pnpm dev` in another terminal and reload the browser when the build completes.

The harness exercises the visual editor and rendering. Test resource registration, the entity picker, and image uploads in a Home Assistant instance. For documentation screenshots, load the [README example](README.md#example) in a single-card panel view with its generated image and test helpers. Turn on the three zones for the dashboard capture and select the lower sprinkler in the editor to show its 180° coverage arc. Before pushing to the public repository, review the staged files, commit history, author email and release assets for real entity IDs, layouts, image URLs, metadata and credentials.

See [Architecture](docs/ARCHITECTURE.md) for the source layout and data flow.

## Publishing a release

1. Run the checks above and verify the card in a Home Assistant instance. Test adding the card, editing and saving it, and toggling a test zone.
2. Update the version in `package.json`. Push the checked commit and a matching `v*` tag to the public repository. The release workflow reruns lint, tests and build, then attaches `visual-sprinkler-card.js` to the GitHub release. Run **Build and Validate** on the public default branch once the asset is available so the HACS check can validate the downloadable bundle.
3. Test installation through **Settings > Marketplace > Add from link** using the public repository. To verify HACS separately, use an installation that still runs HACS on a supported Home Assistant version.

For inclusion in the default Marketplace catalog, the repository must be public, with a description, topics, issues enabled, an OSI-approved license, a root `hacs.json`, a README with a screenshot, and a full GitHub release. The HACS action must pass for category `plugin` with every check enabled. Once the release and passing check are available, submit the repository to [`hacs/default`](https://github.com/hacs/default) in its `plugin` list in alphabetical order. Complete the pull request template with the release and passing workflow links. See the [dashboard packaging guide](https://contributors.home-assistant.io/marketplace/guides/dashboard/) and the [catalog submission guide](https://contributors.home-assistant.io/marketplace/guides/catalog/).

Contributions are licensed under the [MIT License](LICENSE).
