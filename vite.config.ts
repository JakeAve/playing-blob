import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vite-plus";

/** Builds the service worker with a copy of the page and a list of the files to keep. */
function offline(): Plugin {
  return {
    name: "offline",
    apply: "build",
    buildStart() {
      this.emitFile({ type: "chunk", id: "src/sw.js", fileName: "sw.js" });
    },
    generateBundle: {
      order: "post",
      async handler(_, bundle) {
        const { "index.html": page, "sw.js": worker, ...rest } = bundle;
        if (page?.type !== "asset" || worker?.type !== "chunk")
          throw new Error("The offline copy needs the page and the worker.");
        const text = String(page.source);
        const files = Object.keys(rest);
        // The files are named after their contents, so this changes whenever anything does.
        const contents = new TextEncoder().encode(files.join() + text);
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", contents));
        const given = { VERSION: digest.slice(0, 8).join("-"), PAGE: text, FILES: files };
        const lines = Object.entries(given).map(
          ([name, value]) => `const ${name} = ${JSON.stringify(value)};\n`,
        );
        worker.code = lines.join("") + worker.code;
      },
    },
  };
}

export default defineConfig({
  plugins: [svelte(), offline()],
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
