import { expect, test } from "vite-plus/test";
import { adapt, play } from "./play";
import { fromLink, toLink } from "./snapshot";

test("every ocean a game reaches makes a link that opens", { timeout: 120_000 }, async () => {
  for (let seed = 1; seed <= 30; seed++) {
    const { world } = play(seed, seed / 2, adapt);
    const { world: copy } = await fromLink(await toLink(world, seed % 2));
    expect(copy.blobs.length, `seed ${seed}`).toBe(world.blobs.length);
  }
});
