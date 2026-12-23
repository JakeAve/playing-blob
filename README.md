# Playing Blob

![The words Playing Blob, with the B made of two stacked blobs, among blobs with tails and whiskers](public/og.png)

An evolution game set in an open ocean. Your colony drifts, eats and splits on its
own. You decide what it turns into.

There is no goal and no way to win, only a count of how many are alive. The game
won't explain its rules either. Watch who eats, who doesn't and who gets eaten, and
work them out.

Luck is part of it. The ocean runs on its own clock and takes no notice of how well
you are doing.

![A colony of 48 blobs of several kinds, with a predator among them](docs/gameplay.png)

## Play

Play it at [jakeave.github.io/playing-blob](https://jakeave.github.io/playing-blob/), or run
it yourself:

```bash
npm install
npm run dev
```

Tap a blob, then pick what it should become. It changes the next time it is full,
instead of splitting. If the whole colony dies out, you can start again in a new ocean.

## Work on it

It's Svelte and an HTML canvas, built with [Vite+](https://viteplus.dev).

| Command         | Does                                                               |
| --------------- | ------------------------------------------------------------------ |
| `npm run check` | formatting, lint and types                                         |
| `npm test`      | the rules, and whether the balance holds over many simulated games |
| `npm run build` | production build                                                   |

All the rules are in `src/sim.ts`, with the numbers that set the feel at the top.
They run without a browser, so whole games can be simulated in tests. `src/draw.ts`
paints the ocean and `src/App.svelte` is everything around it. Reading any of these
will spoil the game.
