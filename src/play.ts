// Simulated players, for the tests only.
import { eats, newWorld, offersFor, orderChange, seeded, step, type Size, type World } from "./sim";

/** Someone paying attention: evolves a kind for any food that is going to waste. */
export function adapt(world: World) {
  if (world.blobs.length < 6 || world.blobs.filter((b) => b.change).length > 2) return;
  for (const food of world.menu) {
    if (!food.here || world.blobs.filter((b) => eats(b.body, food)).length >= 8) continue;
    for (const blob of world.blobs) {
      const offer = offersFor(world, blob.body).find((body) => eats(body, food));
      if (offer && !blob.change) return orderChange(world, blob.id, offer);
    }
  }
}

export function play(
  seed: number,
  minutes: number,
  player?: (world: World) => void,
  watch?: (world: World) => void,
  size?: Size,
) {
  const world = newWorld(seeded(seed), size);
  let late = 0;
  const steps = minutes * 1800;
  for (let i = 0; i < steps; i++) {
    step(world, 1 / 30);
    watch?.(world);
    if (player && i % 150 === 0) player(world);
    if (i >= steps / 2) late += world.blobs.length;
  }
  return { world, average: late / (steps / 2) };
}
