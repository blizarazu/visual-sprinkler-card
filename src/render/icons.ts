import { html } from "lit";

/** Decorative icon. The surrounding button supplies its accessible name. */
export function buttonIcon(path: string) {
  return html`<svg
    aria-hidden="true"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="currentColor"
  >
    <path d=${path}></path>
  </svg>`;
}
