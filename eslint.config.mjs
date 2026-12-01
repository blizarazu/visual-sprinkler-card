import typescriptEslint from "typescript-eslint";

export default [
  {
    ignores: ["dist/", "node_modules/"],
  },
  ...typescriptEslint.configs.recommended,
  {
    files: ["**/*.ts"],
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
  },
  {
    // Tests reach into a custom element's dynamic API (properties Lovelace
    // sets at runtime, not declared on the DOM lib's `HTMLElement`), which
    // is exactly the situation `any` casts exist for. `src` keeps the rule.
    files: ["test/**/*.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "off",
    },
  },
];
