import { expect, test } from "vite-plus/test";
import { play } from "./play";

test("a colony that never changes stays small and sometimes dies out", { timeout: 60_000 }, () => {
  const games = Array.from({ length: 20 }, (_, i) => play(i + 1, 8));
  // Compare with adapting.test.ts, which plays the same oceans. Apart so they run in parallel.
  expect(games.reduce((sum, game) => sum + game.average, 0) / games.length).toBeLessThan(33);
  expect(games.filter((game) => !game.world.blobs.length).length).toBeGreaterThan(0);
});
