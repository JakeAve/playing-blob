// The tutorial's ocean: small, safe, and never saved. It plays by the real rules, except that
// nothing new turns up and nobody starves or splits until the player has evolved a blob.

import { newWorld, resize, seeded, sizeFor, step, type Size, type World } from "./sim";
import { ORDINARY_PACE } from "./tuning";

/** How long its sides are next to the real ocean's, so its blobs look bigger. */
const ZOOM = 0.45;
/** Blobs are kept between these energies: never starving, and a meal or two short of a split. */
const LEAST = 2.4;
const MOST = 2.9;
/** A changing blob gains this much energy a second between meals, so nobody waits long. */
const HELP = 0.3;
/** How many of each food it starts with, and has at most. */
const FOODS = 14;
/** Where the blobs start, as shares of its length and width. */
const PLACES = [
  [0.2, 0.7],
  [0.3, 0.3],
  [0.5, 0.55],
  [0.7, 0.25],
  [0.75, 0.75],
] as const;

/** Upright, its length runs down the screen, even in a space that is wider than it is tall. */
const sized = (across: number, down: number, upright: boolean): Size => {
  const scale = (sizeFor(across, down).width * ZOOM) / Math.max(across, down);
  const [length, breadth] = upright ? [down, across] : [across, down];
  return { width: length * scale, height: breadth * scale };
};

/** An ocean for a space this big, with squares that no blob can eat yet if there is a newcomer. */
export function practice(
  across: number,
  down: number,
  upright: boolean,
  newcomer: boolean,
  seed: number,
): World {
  const world = newWorld(seeded(seed), sized(across, down, upright));
  world.next.food = Infinity;
  const triangles = world.food.slice(0, FOODS);
  const squares = newcomer
    ? world.food.slice(FOODS, FOODS * 2).map((food) => ({ ...food, shape: "square" as const }))
    : [];
  world.food = [...triangles, ...squares];
  if (newcomer)
    world.menu.push({
      color: "red",
      shape: "square",
      here: true,
      until: Infinity,
      heading: world.rng() * Math.PI * 2,
      pace: ORDINARY_PACE,
    });
  world.blobs.forEach((blob, i) => {
    const [along, over] = PLACES[i % PLACES.length]!;
    blob.x = along * world.width;
    blob.y = over * world.height;
    blob.energy = LEAST;
  });
  return world;
}

export const refit = (world: World, across: number, down: number, upright: boolean) =>
  resize(world, sized(across, down, upright));

export function practiceStep(world: World, dt: number) {
  step(world, dt);
  for (const shape of ["triangle", "square"] as const) {
    // The newest are last, and still off screen.
    const extra = world.food.filter((food) => food.shape === shape).slice(FOODS);
    if (extra.length) world.food = world.food.filter((food) => !extra.includes(food));
  }
  for (const blob of world.blobs)
    if (blob.change) blob.energy += HELP * dt;
    else blob.energy = Math.min(MOST, Math.max(LEAST, blob.energy));
}
