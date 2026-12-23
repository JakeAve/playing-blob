import { expect, test } from "vite-plus/test";
import {
  effect,
  fullAt,
  kindOf,
  mutations,
  newWorld,
  offersFor,
  orderChange,
  seeded,
  step,
  type Body,
  type World,
} from "./sim";

const RED_TRIANGLE = "red:triangle";
const BOTH: Body = { color: "red", sockets: ["circle", "triangle"] };
const SEEDS = [1, 2, 3, 4, 5, 6];

function run(world: World, seconds: number) {
  let total = 0;
  const steps = seconds * 30;
  for (let i = 0; i < steps; i++) {
    step(world, 1 / 30);
    total += world.blobs.length;
  }
  return total / steps;
}

const mean = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0) / numbers.length;
const onReef = (world: World) => world.blobs.filter((b) => b.x > 1200);

test("your colour feeds you, the next poisons you, the third does nothing", () => {
  expect(effect("red", "red")).toBe("food");
  expect(effect("red", "yellow")).toBe("poison");
  expect(effect("red", "blue")).toBe("nothing");
  expect(effect("blue", "red")).toBe("poison");
});

test("one kind hits a ceiling, and settling the reef breaks it", { timeout: 60_000 }, () => {
  const stayed: number[] = [];
  const crossed: number[] = [];
  let reefAlone = 0;
  let reefSettled = 0;
  for (const seed of SEEDS) {
    const alone = newWorld(seeded(seed));
    run(alone, 480);
    stayed.push(run(alone, 60));
    reefAlone += onReef(alone).length;

    const settlers = newWorld(seeded(seed));
    run(settlers, 90);
    for (const blob of settlers.blobs.toSorted((a, b) => b.x - a.x).slice(0, 3))
      orderChange(settlers, blob.id, BOTH);
    run(settlers, 390);
    crossed.push(run(settlers, 60));
    reefSettled += onReef(settlers).length;
  }
  expect(mean(stayed)).toBeGreaterThan(30);
  expect(mean(stayed)).toBeLessThan(60);
  expect(mean(crossed)).toBeGreaterThan(mean(stayed) * 1.2);
  expect(reefAlone / SEEDS.length).toBeLessThan(3);
  expect(reefSettled / SEEDS.length).toBeGreaterThan(8);
});

test("a full blob splits into two, or changes into one", () => {
  const world = newWorld(seeded(1));
  world.food = [];
  const [splits, changes] = world.blobs;
  world.blobs = [splits!, changes!];
  splits!.energy = changes!.energy = fullAt(splits!.body) + 1;
  orderChange(world, changes!.id, BOTH);
  step(world, 1 / 30);
  expect(world.blobs.map((b) => kindOf(b.body)).sort()).toEqual([
    kindOf(BOTH),
    RED_TRIANGLE,
    RED_TRIANGLE,
  ]);
});

test("a change outlives the blob it was given to", () => {
  const world = newWorld(seeded(1));
  world.food = [];
  const doomed = world.blobs[0]!;
  orderChange(world, doomed.id, BOTH);
  doomed.energy = 0;
  step(world, 1 / 30);
  expect(world.blobs).toHaveLength(2);
  expect(world.blobs.filter((b) => b.change)).toHaveLength(1);
});

test("offers are three different bodies and hold still until used", () => {
  const world = newWorld(seeded(3));
  const { body, id } = world.blobs[0]!;
  const offers = offersFor(world, body);
  expect(new Set(offers.map(kindOf)).size).toBe(3);
  expect(offersFor(world, body)).toBe(offers);
  orderChange(world, id, offers[0]!);
  expect(offersFor(world, body)).not.toBe(offers);
  for (const next of mutations({ color: "red", sockets: ["circle"] }))
    expect(next.sockets.length).toBeGreaterThan(0);
});
