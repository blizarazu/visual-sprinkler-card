import { readFileSync } from "node:fs";
import typescript from "@rollup/plugin-typescript";
import resolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";

const licenses = ["LICENSE", "THIRD_PARTY_NOTICES"]
  .map((file) => readFileSync(new URL(file, import.meta.url), "utf8").trimEnd())
  .join("\n\n");

export default [
  {
    input: "src/visual-sprinkler-card.ts",
    output: {
      file: "dist/visual-sprinkler-card.js",
      format: "es",
      sourcemap: "hidden",
      banner: `/*!\n${licenses}\n*/`,
    },
    plugins: [resolve(), typescript(), terser({ format: { comments: /^!/ } })],
  },
  {
    input: "dev/mock-hass.ts",
    output: { file: "dev/mock-hass.js", format: "es", sourcemap: true },
    plugins: [resolve(), typescript()],
  },
];
