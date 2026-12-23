import { expect, test } from "vite-plus/test";
import { kindOf, mutations, newWorld, offersFor, offersLeft, seeded, type Body } from "./sim";
import { OFFERS_LAST } from "./tuning";
import { newOptions } from "./words";

const BODY: Body = {
  colors: ["red"],
  sockets: ["triangle"],
  tails: 1,
  aware: false,
  wary: false,
  splitting: null,
};

/** An ocean where everything has turned up. */
function seen() {
  const world = newWorld(seeded(1));
  world.menu.push({ ...world.menu[0]!, color: "blue", shape: "circle" });
  world.metPredator = world.metPoison = true;
  return world;
}

test("offers hold until their time is up", () => {
  const world = seen();
  const first = offersFor(world, BODY);
  world.time = OFFERS_LAST - 1;
  expect(offersFor(world, BODY)).toBe(first);
  world.time = OFFERS_LAST;
  expect(offersFor(world, BODY)).not.toBe(first);
});

test("every body part gets its turn", () => {
  const world = seen();
  const parts = mutations(BODY, world.menu, world).filter(
    (next) =>
      next.colors.length === 1 && next.colors[0] === "red" && next.sockets[0] === "triangle",
  );
  const got = new Set<string>();
  for (let set = 0; set < parts.length; set++) {
    world.time = set * OFFERS_LAST;
    got.add(kindOf(offersFor(world, BODY).at(-1)!));
  }
  expect(got.size).toBe(parts.length);
});

test("no countdown when there is nothing else to offer", () => {
  const world = newWorld(seeded(1));
  offersFor(world, world.blobs[0]!.body);
  expect(newOptions(offersLeft(world, world.blobs[0]!.body))).toBe("");
});

test("a set nobody saw doesn't use up a turn", () => {
  const world = seen();
  offersFor(world, BODY, false);
  expect(world.offered.size).toBe(0);
  offersFor(world, BODY);
  expect(world.offered.size).toBeGreaterThan(0);
});
