import { expect, test } from "vite-plus/test";
import { play } from "./play";
import { hintsDue } from "./words";

test("the opening brings in one thing at a time, in order", { timeout: 60_000 }, () => {
  for (const seed of Array.from({ length: 30 }, (_, i) => i + 1)) {
    const log: string[] = [];
    const hints = new Set<number>();
    const note = (thing: string, happened: unknown) => {
      if (happened && !log.includes(thing)) log.push(thing);
    };
    play(seed, 5, undefined, (world) => {
      hints.add(hintsDue(world));
      const [, second, third] = world.menu;
      note("shape", second && second.color === "red" && second.shape !== "triangle");
      note("poison", world.tide);
      note("color", third && third.color !== "red");
      note("predator", world.predators.length === 1 && world.predators[0]!.colors.length === 1);
      note("everything else", world.famineUntil || world.predators.length > 1);
      if (!world.metPredator) expect(world.menu.every((food) => food.here)).toBe(true);
    });
    expect(log.slice(0, 4)).toEqual(["shape", "poison", "color", "predator"]);
    // Every hint gets its turn, one at a time.
    expect([...hints]).toEqual([1, 2, 3, 4, 5]);
  }
});
