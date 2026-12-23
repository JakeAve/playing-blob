import { expect, test } from "vite-plus/test";
import {
  HEIGHT,
  WIDTH,
  addBlob,
  eats,
  fullAt,
  kindOf,
  mutations,
  newWorld,
  orderChange,
  seeded,
  step,
  type Body,
  type Color,
  type FoodKind,
} from "./sim";

const RED_TRIANGLE: Body = { colors: ["red"], sockets: ["triangle"] };
const BLUE_TRIANGLE: Body = { colors: ["blue"], sockets: ["triangle"] };
const RED_CIRCLE: Body = { colors: ["red"], sockets: ["circle"] };
const RED_BLUE: Body = { colors: ["red", "blue"], sockets: ["triangle"] };
const MENU: FoodKind[] = [
  { color: "red", shape: "triangle" },
  { color: "blue", shape: "triangle" },
  { color: "blue", shape: "circle" },
];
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
    world.food = [{ x, y, color: "red", shape: "triangle", vx: 0, vy: 0, spin: 0, poison }];
    step(world, 1 / 30);
    expect(world.puffs.map((puff) => puff.kind)).toEqual([poison ? "poison" : "meal"]);
    return blob.energy;
  };
  expect(energyAfter(false)).toBeGreaterThan(2.9);
  expect(energyAfter(true)).toBeLessThan(2);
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

test("a predator eats every colour it wears, and never any other", () => {
  const left = (colors: Color[]) => {
    const world = newWorld(seeded(1));
    world.food = [];
    world.blobs = world.blobs.slice(0, 2);
    Object.assign(world.blobs[0]!, { x: 1000, y: 450, body: BLUE_TRIANGLE });
    Object.assign(world.blobs[1]!, { x: 1100, y: 450, body: RED_TRIANGLE });
    world.predators = [{ x: 1000, y: 450, heading: 0, colors, digesting: 0, until: 60 }];
    for (let i = 0; i < 20 * 30; i++) step(world, 1 / 30);
    return world.blobs.map((b) => kindOf(b.body));
  };
  expect(left(["red"])).toEqual([kindOf(BLUE_TRIANGLE)]);
  expect(left(["yellow"])).toHaveLength(2);
  expect(left(["red", "blue"])).toEqual([]);
});

test("food and predators only ever enter and leave past the edges", () => {
  const world = newWorld(seeded(2));
  world.blobs = []; // Nobody to eat the food, so drifting out is the only way to go.
  const outside = ({ x, y }: { x: number; y: number }) => x < 0 || y < 0 || x > WIDTH || y > HEIGHT;
  let before = new Set<{ x: number; y: number }>([...world.food, ...world.predators]);
  let entered = 0;
  let left = 0;
  let inView = 0;
  for (let i = 0; i < 6 * 1800; i++) {
    step(world, 1 / 30);
    const now = new Set<{ x: number; y: number }>([...world.food, ...world.predators]);
    for (const thing of now) {
      if (before.has(thing)) continue;
      entered++;
      if (!outside(thing)) inView++;
    }
    for (const thing of before) {
      if (now.has(thing)) continue;
      left++;
      if (!outside(thing)) inView++;
    }
    before = now;
  }
  expect(inView).toBe(0);
  expect(Math.min(entered, left)).toBeGreaterThan(500);
});

test("poison drifts in, and nothing on screen turns into it", () => {
  const world = newWorld(seeded(1));
  const before = [...world.food];
  world.tide = { trait: "red", until: 60 };
  for (let i = 0; i < 10 * 30; i++) step(world, 1 / 30);
  const added = world.food.filter((food) => !before.includes(food));
  expect(added.length).toBeGreaterThan(5);
  expect(added.every((food) => food.poison)).toBe(true);
  expect(before.some((food) => food.poison)).toBe(false);
});

test("variety is insurance: a mixed colony outlives a tide that guts a specialist", () => {
  const survivors = (seed: number, mixed: boolean) => {
    const world = newWorld(seeded(seed));
    world.next = { food: Infinity, tide: Infinity, visit: Infinity };
    world.menu = (["triangle", "circle"] as const).map((shape) => ({
      color: "red",
      shape,
      here: true,
      until: Infinity,
      heading: 0,
    }));
    world.blobs = [];
    for (let i = 0; i < 12; i++)
      addBlob(world, 150 * (i + 1), 450, mixed && i % 2 ? RED_CIRCLE : RED_TRIANGLE);
    world.tide = { trait: "triangle", until: 60 };
    for (let i = 0; i < 60 * 30; i++) step(world, 1 / 30);
    return world.blobs.length;
  };
  const total = (mixed: boolean) =>
    [1, 2, 3, 4, 5, 6].reduce((sum, seed) => sum + survivors(seed, mixed), 0);
  expect(total(true)).toBeGreaterThan(total(false) * 1.5);
});
