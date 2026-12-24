import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vite-plus";

/** Tells the service worker which files to keep, and names the version after what is in them. */
function offline(): Plugin {
  return {
    name: "offline",
    apply: "build",
    generateBundle: {
      order: "post",
      async handler(_, bundle) {
        const page = bundle["index.html"];
        if (page?.type !== "asset") throw new Error("The offline copy needs the page.");
        const files = Object.keys(bundle).filter((file) => file !== "index.html");
        // The other files are named after their contents, and the page names them.
        const contents = new TextEncoder().encode(files.join() + String(page.source));
        const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", contents));
        const version = digest.slice(0, 8).join("-");
        // The page is kept under the address people open, not under its file name.
        const source = `const VERSION = "${version}";\nconst FILES = ${JSON.stringify(["./", ...files])};\n`;
        this.emitFile({ type: "asset", fileName: "sw-files.js", source });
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
