# Playing Blob

![The words Playing Blob, with the B made of two stacked blobs, among blobs with flagella and cilia](public/og.png)

An evolution game set in an open ocean. Your colony drifts, eats and splits on its
own. You decide what it turns into.

There is no goal and no way to win, only a count of how many are alive. The ocean opens
gently, with one new thing at a time: a shape, poison, a color, then a predator. A short
hint introduces each one in your first game, and every change says what it gains and
costs. The rest is yours to work out.

Luck is part of it. The ocean doesn't care how well you're doing.

Sound and music start with your first tap, and the Sound button turns both off. The music
is made live as you play, and the pause menu sets its volume. The recordings are from
rubberduck's public domain (CC0) packs on [OpenGameArt](https://opengameart.org).

![A colony of 60 blobs of several species, with a predator among them](docs/gameplay.png)

## Play

Play it at [jakeave.github.io/playing-blob](https://jakeave.github.io/playing-blob/), or run
it yourself:

```bash
npm install
npm run dev
```

Tap a blob, then pick what it should become. The next time it's full, it splits
in two, and both belong to the new species. If the whole colony dies out, you can start again in a new ocean.

You can install it from your browser's menu (on iPhone, Share, then Add to Home Screen). Once
it has loaded, it also works offline. On iPhone the installed game keeps its own saves, so it
starts with a new ocean.

## Work on it

It's Svelte and an HTML canvas, built with [Vite+](https://viteplus.dev).

| Command         | Does                                                               |
| --------------- | ------------------------------------------------------------------ |
| `npm run check` | formatting, lint and types                                         |
| `npm test`      | the rules, and whether the balance holds over many simulated games |
| `npm run build` | production build                                                   |

All the rules are in `src/sim.ts`, and every number that sets the feel is in
`src/tuning.ts`. They run without a browser, so whole games can be simulated in tests. `src/draw.ts`
paints the ocean and `src/App.svelte` puts the screen together from the parts beside it. Reading any of these
will spoil the game.
