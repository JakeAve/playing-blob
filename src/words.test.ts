import { expect, test } from "vite-plus/test";
import { mutations, speedOf, type Body, type FoodKind } from "./sim";
import { PREDATOR_SPEED } from "./tuning";
import { caption } from "./words";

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
