import { expect, test } from "vite-plus/test";
import { mutations, speedOf, type Body, type FoodKind } from "./sim";
import { PREDATOR_SPEED } from "./tuning";
import { caption, clock, tally } from "./words";

const BODY: Body = {
  colors: ["red", "blue"],
  sockets: ["triangle"],
  tails: 1,
  aware: false,
  wary: true,
};
const MENU: FoodKind[] = [
  { color: "red", shape: "triangle" },
  { color: "blue", shape: "circle" },
];

test("every change on offer gets a caption of its own", () => {
  const offers = mutations(BODY, MENU, { metPredator: true, metPoison: true });
  const titles = offers.map((next) => caption(BODY, next).title);
  expect(titles.toSorted()).toEqual(
    [
      "Also eats red and blue circles",
      "Eats red and blue circles",
      "Eyespots",
      "No flagellum",
      "No cilia",
      "Stops eating blue",
      "Stops eating red",
      "Two flagella",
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
