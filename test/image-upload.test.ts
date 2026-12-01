import { describe, it, expect, vi } from "vitest";
import { uploadImage } from "../src/ha/image-upload";

const hass = { auth: { data: { access_token: "tok" } } } as any;
const file = new File([new Uint8Array([1, 2, 3])], "garden.png", { type: "image/png" });

describe("uploadImage", () => {
  it("posts the file and returns the serve url", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "abc123" }),
    }) as never;
    expect(await uploadImage(hass, file)).toBe("/api/image/serve/abc123/original");
    const [url, init] = (globalThis.fetch as any).mock.calls[0];
    expect(url).toBe("/api/image/upload");
    expect(init.headers.Authorization).toBe("Bearer tok");
    expect(init.body).toBeInstanceOf(FormData);
  });

  it("raises a readable error when the upload is rejected", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: false, status: 413 }) as never;
    await expect(uploadImage(hass, file)).rejects.toThrow(/413/);
  });

  // An `ok` response with no `id` would otherwise silently resolve to
  // "/api/image/serve/undefined/original" — one legitimate config-changed
  // pointing at a URL that will never serve anything, with no error to
  // explain why. This must throw instead.
  it("raises a readable error when the response has no image id", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }) as never;
    await expect(uploadImage(hass, file)).rejects.toThrow(/no image id/);
  });
});
