import { expect, test } from "vite-plus/test";
import {
  eats,
  fullAt,
  kindOf,
  mutations,
  newWorld,
  offersFor,
  orderChange,
  seeded,
  step,
  type Body,
  type FoodKind,
  type World,
} from "./sim";

const RED_TRIANGLE: Body = { colors: ["red"], sockets: ["triangle"] };
const BLUE_TRIANGLE: Body = { colors: ["blue"], sockets: ["triangle"] };
const RED_BLUE: Body = { colors: ["red", "blue"], sockets: ["triangle"] };
const MENU: FoodKind[] = [
  { color: "red", shape: "triangle" },
  { color: "blue", shape: "triangle" },
  { color: "blue", shape: "circle" },
];
const SEEDS = [1, 2, 3, 4, 5, 6];

/** Someone paying attention: evolves a kind for any food that is going to waste. */
function adapt(world: World) {
  if (world.blobs.length < 8 || world.blobs.filter((b) => b.change).length > 2) return;
  for (const food of world.menu) {
    if (world.blobs.filter((b) => eats(b.body, food)).length >= 8) continue;
    for (const blob of world.blobs) {
      const offer = offersFor(world, blob.body).find((body) => eats(body, food));
      if (offer && !blob.change) return orderChange(world, blob.id, offer);
    }
  }
}

function play(seed: number, minutes: number, player?: (world: World) => void) {
  const world = newWorld(seeded(seed));
  let late = 0;
  const steps = minutes * 1800;
  for (let i = 0; i < steps; i++) {
    step(world, 1 / 30);
    if (player && i % 180 === 0) player(world);
    if (i >= steps / 2) late += world.blobs.length;
  }
  return { world, average: late / (steps / 2) };
}
const mean = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0) / numbers.length;

test("standing still hits a ceiling, and adapting breaks it", { timeout: 60_000 }, () => {
  const still = SEEDS.map((seed) => play(seed, 8));
  const adapting = SEEDS.map((seed) => play(seed, 8, adapt));
  for (const { world } of [...still, ...adapting]) expect(world.blobs.length).toBeGreaterThan(0);
  expect(mean(still.map((g) => g.average))).toBeLessThan(45);
  expect(mean(adapting.map((g) => g.average))).toBeGreaterThan(
    mean(still.map((g) => g.average)) * 1.4,
  );
  // New food only comes once the last one is being eaten.
  for (const { world } of still) expect(world.menu).toHaveLength(2);
  expect(mean(adapting.map((g) => g.world.menu.length))).toBeGreaterThan(3);
});

test("the ocean opens with red triangles, then adds a colour, one step at a time", () => {
  for (const seed of SEEDS) {
    const { world } = play(seed, 6, adapt);
    const [first, second] = world.menu;
    expect(first).toEqual({ color: "red", shape: "triangle" });
    expect(second?.shape).toBe("triangle");
    world.menu.slice(1).forEach((food, i) => {
      const earlier = world.menu.slice(0, i + 1);
      expect(earlier.some((f) => f.color === food.color || f.shape === food.shape)).toBe(true);
    });
  }
});

test("only a match of both colour and shape gets in", () => {
  expect(eats(RED_TRIANGLE, { color: "red", shape: "triangle" })).toBe(true);
  expect(eats(RED_TRIANGLE, { color: "blue", shape: "triangle" })).toBe(false);
  expect(eats(RED_TRIANGLE, { color: "red", shape: "circle" })).toBe(false);
  expect(eats(RED_BLUE, { color: "blue", shape: "triangle" })).toBe(true);
});

test("smooth feeds and spiky hurts", () => {
  const energyAfter = (poison: boolean) => {
    const world = newWorld(seeded(1));
    const blob = world.blobs[0]!;
    world.blobs = [blob];
    const { x, y } = blob;
    world.food = [{ x, y, color: "red", shape: "triangle", poison, age: 1, spin: 0 }];
    step(world, 1 / 30);
    return blob.energy;
  };
  expect(energyAfter(false)).toBeGreaterThan(2.9);
  expect(energyAfter(true)).toBeLessThan(1.1);
});

test("mutations: nothing until a second food, then colours, then shapes", () => {
  const kinds = (body: Body, menu: FoodKind[]) => mutations(body, menu).map(kindOf).sort();
  expect(kinds(RED_TRIANGLE, MENU.slice(0, 1))).toEqual([]);
  expect(kinds(RED_TRIANGLE, MENU.slice(0, 2))).toEqual(
    [kindOf(BLUE_TRIANGLE), kindOf(RED_BLUE)].sort(),
  );
  expect(mutations(RED_TRIANGLE, MENU).every((b) => b.sockets.length === 1)).toBe(true);
  expect(mutations(RED_BLUE, MENU).some((b) => b.sockets.length === 2)).toBe(true);
});

test("a full blob splits into two, or changes into one", () => {
  const world = newWorld(seeded(1));
  world.food = [];
  const [splits, changes] = world.blobs;
  world.blobs = [splits!, changes!];
  splits!.energy = changes!.energy = fullAt(RED_TRIANGLE) + 1;
  orderChange(world, changes!.id, BLUE_TRIANGLE);
  step(world, 1 / 30);
  expect(world.blobs.map((b) => kindOf(b.body)).sort()).toEqual(
    [BLUE_TRIANGLE, RED_TRIANGLE, RED_TRIANGLE].map(kindOf).sort(),
  );
});

test("a change outlives the blob it was given to", () => {
  const world = newWorld(seeded(1));
  world.food = [];
  const doomed = world.blobs[0]!;
  const before = world.blobs.length;
  orderChange(world, doomed.id, BLUE_TRIANGLE);
  doomed.energy = 0;
  step(world, 1 / 30);
  expect(world.blobs).toHaveLength(before - 1);
  expect(world.blobs.filter((b) => b.change)).toHaveLength(1);
});

test("a predator goes for its favourite colour, and others only when hungry", () => {
  const hunt = (energy: number) => {
    const world = newWorld(seeded(1));
    world.food = [];
    const [near, far] = world.blobs;
    world.blobs = [near!, far!];
    Object.assign(near!, { x: 1000, y: 450, body: BLUE_TRIANGLE });
    Object.assign(far!, { x: 1200, y: 450, body: RED_TRIANGLE });
    world.predators = [{ x: 1000, y: 450, heading: 0, color: "red", energy, digesting: 0 }];
    step(world, 1 / 30);
    return world.blobs.map((b) => kindOf(b.body));
  };
  expect(hunt(6)).toContain(kindOf(BLUE_TRIANGLE));
  const world = newWorld(seeded(1));
  world.food = [];
  const only = world.blobs[0]!;
  world.blobs = [only];
  Object.assign(only, { x: 1000, y: 450, body: BLUE_TRIANGLE });
  world.predators = [{ x: 1000, y: 450, heading: 0, color: "red", energy: 1, digesting: 0 }];
  step(world, 1 / 30);
  expect(world.blobs).toHaveLength(0);
});
