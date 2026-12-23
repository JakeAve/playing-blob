import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [svelte()],
  staged: {
    "*": "vp check --fix",
  },
  fmt: {},
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    overrides: [
      {
        // Numbers that change the game belong in src/tuning.ts. This can't catch a stray 1 or 2.
        files: ["src/sim.ts"],
        rules: { "no-magic-numbers": ["error", { ignore: [-1, 0, 1, 2] }] },
      },
    ],
    options: { typeAware: true, typeCheck: true },
  },
});
