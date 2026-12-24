import { expect, test } from "vite-plus/test";
import { addBlob, fullest, kindOf, living, newWorld, seeded, type Body } from "./sim";
import { trendOf } from "./trend";

const RED: Body = {
  colors: ["red"],
  sockets: ["triangle"],
  tails: 0,
  aware: false,
  wary: false,
  splitting: null,
};
const BLUE: Body = { ...RED, colors: ["blue"] };

test("living species are counted, most blobs first", () => {
  const world = newWorld(seeded(1));
  world.blobs = [];
  addBlob(world, 0, 0, RED);
  addBlob(world, 0, 0, BLUE);
  addBlob(world, 0, 0, BLUE);
  expect(living(world).map(({ id, count }) => [id, count])).toEqual([
    [kindOf(BLUE), 2],
    [kindOf(RED), 1],
  ]);
});

test("choosing a species picks its fullest blob that isn't already due to change", () => {
  const world = newWorld(seeded(1));
  world.blobs = [];
  const [low, high, due] = [1, 2, 3].map((energy) =>
    Object.assign(addBlob(world, 0, 0, RED), { energy }),
  );
  due!.change = BLUE;
  expect(fullest(world, kindOf(RED))).toBe(high);
  world.blobs = [due!, low!];
  expect(fullest(world, kindOf(RED))).toBe(low);
  expect(fullest(world, kindOf(BLUE))).toBeUndefined();
});

test("the trend line starts and ends on the real population, however long the game", () => {
  const census = (total: number, time: number) => ({
    total,
    time,
    counts: new Map(),
    spawns: 0,
    spawnsBy: new Map(),
  });
  expect(trendOf([census(5, 0)])).toBe("M1.0 2.0");
  const long = trendOf(Array.from({ length: 5000 }, (_, i) => census(i, i)));
  expect(long.split("L")).toHaveLength(24);
  expect(long.startsWith("M1.0 18.0L")).toBe(true);
  expect(long.endsWith("L45.0 2.0")).toBe(true);
  // Halfway along is halfway through the game, though most censuses come late.
  const sparse = [
    census(0, 0),
    census(10, 50),
    ...Array.from({ length: 50 }, (_, i) => census(20, 100 + i / 100)),
  ];
  expect(trendOf(sparse).split("L")[12]).toMatch(/ 10\.0$/);
});
