import { expect, test } from "vite-plus/test";
import { adapt, play } from "./play";
import type { World } from "./sim";

const SEEDS = [1, 2, 3, 4, 5, 6];

test("the ocean does the same thing whatever the player does", { timeout: 60_000 }, () => {
  const events = (seed: number, player?: typeof adapt) => {
    const log: string[] = [];
    const seen = new Set<object>();
    play(seed, 6, player, ({ menu, tide, famineUntil, predators }) => {
      const now = [
        ...menu.map(
          (food) =>
            `${food.color} ${food.shape} ${food.here} ${food.until} ${food.heading} ${food.pace}`,
        ),
        tide && `${tide.trait} ${tide.until}`,
        famineUntil,
      ].join();
      if (now !== log.at(-1)) log.push(now);
      // Only arrivals: how long one takes to swim out depends on where its last meal was.
      for (const hunter of predators) {
        if (!seen.has(hunter)) log.push(`${hunter.colors.join()} ${hunter.until}`, now);
        seen.add(hunter);
      }
    });
    return log;
  };
  for (const seed of SEEDS) {
    const still = events(seed);
    expect(still.length).toBeGreaterThan(10);
    expect(events(seed, adapt)).toEqual(still);
  }
});

test("foods, tides and predators come and go", { timeout: 60_000 }, () => {
  let left = 0;
  let returned = 0;
  let tides = 0;
  let visits = 0;
  let hopeless = 0;
  for (const seed of SEEDS) {
    const away = new Set<string>();
    let hadTide = false;
    let hunters = 0;
    const watch = ({ menu, tide, predators }: World) => {
      for (const { color, shape, here } of menu) {
        const key = color + shape;
        if (!here && !away.has(key)) {
          away.add(key);
          left++;
        }
        if (here && away.delete(key)) returned++;
      }
      if (tide && !hadTide) tides++;
      hadTide = !!tide;
      if (predators.length < hunters) visits++;
      hunters = predators.length;
      // Never a hopeless ocean: something clean is always drifting in.
      if (!menu.some((f) => f.here && f.color !== tide?.trait && f.shape !== tide?.trait))
        hopeless++;
    };
    const { world } = play(seed, 9, undefined, watch);
    expect(world.menu[0]).toMatchObject({ color: "red", shape: "triangle" });
    expect(world.menu[1]?.shape).toBe("triangle");
    expect(world.menu[1]?.color).not.toBe("red");
  }
  expect(hopeless).toBe(0);
  for (const count of [left, returned, tides, visits]) expect(count).toBeGreaterThan(SEEDS.length);
});
