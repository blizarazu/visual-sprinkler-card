// Rollup's entry point — the single file `dist/visual-sprinkler-card.js` is
// built from, with Lit bundled in (docs/ARCHITECTURE.md §Build and
// verification). Its only job is to make the card known: import it, which
// registers the `visual-sprinkler-card` custom element as a side effect of
// its `@customElement` decorator, then advertise it to Lovelace's card
// picker via `window.customCards`.
//
// Both the card and the editor are imported here: `src/editor/editor.ts`
// registers `visual-sprinkler-card-editor` as a side effect of its own
// `@customElement` decorator, the exact tag name `src/card.ts`'s
// `getConfigElement()` asks Lovelace to create.
import "./card";
import "./editor/editor";

declare global {
  interface Window {
    customCards?: {
      type: string;
      name: string;
      description: string;
      preview: boolean;
      documentationURL: string;
    }[];
  }
}

window.customCards = window.customCards ?? [];
window.customCards.push({
  type: "visual-sprinkler-card",
  name: "Visual Sprinkler Card",
  description: "Shows sprinkler and drip irrigation on a garden photo or plan.",
  preview: true,
  documentationURL: "https://github.com/blizarazu/visual-sprinkler-card",
});
