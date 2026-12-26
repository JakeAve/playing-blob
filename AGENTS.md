# Where code goes

- `src/tuning.ts`: every number that affects who eats, splits, starves or gets eaten.
- `src/sim.ts`: the rules of the ocean. No DOM, no canvas, no Svelte.
- `src/draw.ts`: painting the canvas. `src/view.ts`: how the ocean fits the screen.
- `src/words.ts`: words worked out from the game, like hints, captions and descriptions.
- `src/*.svelte`: one part of the screen each. `src/App.svelte` only connects them.
- `src/sound.ts` and `src/music.ts`: making the noise. `src/mixer.svelte.ts`: which of it is on.
- `src/practice.ts`: the tutorial's own small ocean, where nothing goes wrong.
- `src/save.ts`: what the browser remembers between visits.
- `src/session.ts`: which game a tab plays, and keeping it saved.
- `src/snapshot.ts`: turning an ocean into plain JSON and back.
- `src/sw.js`: the copy that opens offline. `vite.config.ts` gives it the page and files at build.
- `src/styles/tokens.css`: every color, size and duration used in styles. `src/styles/base.css`:
  the few styles every part shares, like `.button`.

## Rules

1. **No magic numbers in the rules.** A number that changes the game goes in `tuning.ts` with a
   name and a comment saying what it does and in what unit. Lint checks `sim.ts` for this, but it
   can't see a stray 1 or 2, so watch for those.
2. **Work out linked numbers.** If one number depends on another, calculate it. If words make a
   claim about a number, test the claim.
3. **Numbers about looks stay put.** Proportions in `draw.ts` and pixels in a component are fine
   where they are used. Name one when it is used twice or its meaning isn't plain.
4. **Keep `App.svelte` small.** A part of the screen with its own markup and styles is its own
   component. Logic that doesn't touch the screen goes in a `.ts` file, where it can be tested.
5. **Rules never live in components.** A component asks `sim.ts` and shows the answer.
6. **Don't split for its own sake.** Split when a file does two jobs, not when it gets long.
7. **Moving code or numbers must not change the game.** Keep it apart from changes to balance,
   and compare simulated games from before and after.

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Imports

Import `defineConfig` from `vite-plus` in `vite.config.ts`. Import test APIs from `vite-plus/test`, for example `import { describe, expect, it } from 'vite-plus/test'`, not from `vitest`. A single `vite-plus` install provides them.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->
