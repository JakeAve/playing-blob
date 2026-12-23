import { expect, test } from "vite-plus/test";
import { adapt, play } from "./play";

test("a colony that adapts grows larger and usually survives", { timeout: 60_000 }, () => {
  const games = Array.from({ length: 20 }, (_, i) => play(i + 1, 8, adapt));
  // Well clear of the ceiling in still.test.ts, which plays the same oceans.
  expect(games.reduce((sum, game) => sum + game.average, 0) / games.length).toBeGreaterThan(42);
  expect(games.filter((game) => game.world.blobs.length).length).toBeGreaterThanOrEqual(14);
});
