import { expect, test } from "vite-plus/test";
import { play } from "./play";
import { mutations, speedOf, type Body, type FoodKind } from "./sim";
import { PREDATOR_SPEED } from "./tuning";
import { caption, clock, hintFor, HINTS, sizeUp, tally, timeKept } from "./words";

const BODY: Body = {
  colors: ["red", "blue"],
  sockets: ["triangle"],
  tails: 1,
  aware: false,
  wary: true,
  splitting: null,
};
const MENU: FoodKind[] = [
  { color: "red", shape: "triangle" },
  { color: "blue", shape: "circle" },
];

test("every change on offer gets a caption of its own", () => {
  const offers = mutations(BODY, MENU, {
    metPredator: true,
    metPoison: true,
    famineUntil: 1,
  });
  const titles = offers.map((next) => caption(BODY, next).title);
  expect(titles.toSorted()).toEqual(
    [
      "Also eats red and blue circles",
      "Eats red and blue circles",
      "Budding",
      "Eyespots",
      "No flagellum",
      "No cilia",
      "Stops eating blue",
      "Stops eating red",
      "Two flagella",
      "Vacuole",
    ].toSorted(),
  );
});

test("tails promise an escape only to a blob that can see predators", () => {
  const detail = (aware: boolean) =>
    caption({ ...BODY, aware }, { ...BODY, aware, tails: 2 }).detail;
  expect(detail(true)).toContain("Outswims predators");
  expect(detail(false)).toContain("Needs eyespots");
});

test("the captions are right about who outswims a predator", () => {
  expect(speedOf({ ...BODY, tails: 1 })).toBeLessThan(PREDATOR_SPEED);
  expect(speedOf({ ...BODY, tails: 2 })).toBeGreaterThan(PREDATOR_SPEED);
});

test("three of a thing read as a list", () => {
  const to: Body = { ...BODY, sockets: ["triangle", "circle", "square"] };
  expect(caption({ ...to, colors: ["blue"] }, to).title).toBe(
    "Also eats red triangles, circles, and squares",
  );
});

test("a moment is told by its blobs, species and time", () => {
  expect(tally(44, 6)).toBe("44 blobs, 6 species");
  expect(tally(1, 1)).toBe("1 blob, 1 species");
  expect(clock(462.9)).toBe("7:42");
  expect(clock(5)).toBe("0:05");
});

test("a friend is told what is in the ocean, and of predators only if there are any", () => {
  const { world } = play(1, 0);
  world.predators = [];
  const size = `${tally(world.blobs.length, 1)}.`;
  expect(sizeUp(world)).toBe(size);
  world.predators = [{ x: 0, y: 0, heading: 0, colors: ["red"], digesting: 0, until: 9 }];
  expect(sizeUp(world)).toBe(`${size} Predators are here.`);
});

test("the time kept going runs from taking over to the last census with a blob", () => {
  const at = (time: number, total: number) => ({
    time,
    total,
    counts: new Map(),
    spawns: 0,
    spawnsBy: new Map(),
  });
  expect(timeKept([at(50, 4), at(51, 6), at(300, 1), at(300.5, 0)])).toBe(250);
  expect(timeKept([at(50, 0)])).toBe(0);
});

test("finishing the tutorial drops the first hint, shortens the second and keeps the rest", () => {
  const hints = (taught: boolean) => HINTS.map((_, i) => hintFor(i + 1, taught));
  expect(hints(false)).toEqual(HINTS);
  expect(hints(true)).toEqual([
    undefined,
    "A new shape! Tap a blob to evolve it.",
    ...HINTS.slice(2),
  ]);
});
