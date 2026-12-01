// Uploads the garden photo to Home Assistant's image integration and hands
// back a URL the card's own `image` field can point at.
//
// The editor uses this endpoint so users can upload a file from the browser.
//
// Two details that make or break this request:
// - The field name inside the `FormData` must be `file` — Home Assistant's
//   image integration reads it by that name and nothing else.
// - `Content-Type` is never set by hand. `FormData` bodies are
//   `multipart/form-data` with a boundary the browser generates per
//   request; only `fetch` itself knows that boundary, so only `fetch` can
//   write a `Content-Type` header the server can actually parse. Setting it
//   ourselves produces a request Home Assistant rejects, and the failure
//   looks like a server bug rather than the client mistake it is.

import type { HomeAssistant } from "custom-card-helpers";

/**
 * Uploads `file` to Home Assistant's `/api/image/upload` endpoint and
 * returns the URL that serves it back: `/api/image/serve/<id>/original`.
 * Rejects with an `Error` whose message names the HTTP status on any
 * non-OK response, so a too-large photo (HTTP 413) is diagnosable from the
 * message the user sees rather than surfacing as a silent no-op.
 */
export async function uploadImage(hass: HomeAssistant, file: File): Promise<string> {
  const body = new FormData();
  body.append("file", file);

  const response = await fetch("/api/image/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${hass.auth.data.access_token}`,
    },
    body,
  });

  if (!response.ok) {
    throw new Error(`Image upload failed: HTTP ${response.status}`);
  }

  // An `ok` response is not proof the body actually carries an `id` — a
  // proxy rewriting the body, an HA API shape change, or a mis-shaped mock
  // could all produce one that doesn't. Interpolating an
  // unvalidated `id` would silently build a URL that serves nothing
  // ("/api/image/serve/undefined/original"), reach `_emit` as one
  // perfectly legitimate `config-changed`, and show the user no error at
  // all — worse than a failed upload, because something did happen, quietly,
  // to the wrong value. Throwing here, with a message that names the actual
  // problem, keeps this distinguishable from a transport failure (the
  // `HTTP <status>` case above).
  const payload = (await response.json()) as { id?: unknown };
  if (typeof payload.id !== "string" || payload.id.length === 0) {
    throw new Error("Image upload succeeded but the response contained no image id.");
  }
  return `/api/image/serve/${payload.id}/original`;
}
