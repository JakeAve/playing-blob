import { expect, test } from "vite-plus/test";
import { practice, practiceStep, refit } from "./practice";
import { kindOf, living, offersFor, orderChange } from "./sim";
import { STEP } from "./tuning";
import { viewOf } from "./view";
import { caption } from "./words";

const SCREENS = [
  [375, 500, true],
  [390, 380, true],
  [812, 180, false],
  [1280, 560, false],
] as const;
const seeds = Array.from({ length: 30 }, (_, i) => i + 1);

test("nothing happens in the practice ocean however long the player waits", () => {
  const world = practice(375, 500, true, true, 1);
  for (let i = 0; i < 300 / STEP; i++) practiceStep(world, STEP);
  expect(world.blobs).toHaveLength(5);
  expect(world.menu).toHaveLength(2);
  expect(world.predators).toHaveLength(0);
  expect(world.food.some((food) => food.poison)).toBe(false);
});

test("the one change on offer is the one the tutorial talks about", () => {
  const world = practice(375, 500, true, true, 1);
  const { body } = world.blobs[0]!;
  const offers = offersFor(world, body);
  expect(offers.map((next) => caption(body, next).title)).toEqual(["Eats red squares"]);
});

test("a blob told to evolve soon becomes two of a new species, on any screen", () => {
  for (const [across, down, upright] of SCREENS)
    for (const seed of seeds) {
      const world = practice(across, down, upright, true, seed);
      const blob = world.blobs[seed % 5]!;
      const [next] = offersFor(world, blob.body);
      orderChange(world, blob.id, next!);
      let waited = 0;
      while (!world.cues.includes("evolved") && waited < 60) {
        practiceStep(world, STEP);
        waited += STEP;
      }
      expect(waited).toBeLessThan(8);
      expect(living(world).find(({ id }) => id === kindOf(next!))?.count).toBe(2);
      expect(world.blobs).toHaveLength(6);
    }
});

test("the ocean keeps the way it is turned when a taller card leaves it less room", () => {
  const world = practice(390, 474, true, true, 1);
  expect(viewOf(390, 474, world).upright).toBe(true);
  refit(world, 390, 380, true);
  const { upright, toScreen } = viewOf(390, 380, world);
  expect(upright).toBe(true);
  const corner = toScreen({ x: world.width, y: world.height });
  expect(corner.x).toBeCloseTo(0);
  expect(corner.y).toBeCloseTo(380);
});
