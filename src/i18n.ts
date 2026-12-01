import type { HomeAssistant } from "custom-card-helpers";

export type Translate = (english: string, spanish: string) => string;

export const english: Translate = (label) => label;
const spanish: Translate = (_, label) => label;

export function messages(hass?: HomeAssistant): Translate {
  const language = hass?.locale?.language ?? hass?.language ?? "en";
  return /^es(?:[-_]|$)/i.test(language) ? spanish : english;
}
