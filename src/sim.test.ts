import { expect, test } from "vite-plus/test";
import {
  addBlob,
  eats,
  fullAt,
  kindOf,
  mutations,
  newWorld,
  offersFor,
  orderChange,
  seeded,
  splitsAt,
  step,
  upkeep,
  type Body,
  type Color,
  type FoodKind,
} from "./sim";
import { adapt, play } from "./play";
import {
  BUD_ENERGY,
  CALM,
  FAMINE_STAY,
  HARSHER_EVERY,
  HEIGHT,
  START_BLOBS,
  VACUOLE_ENERGY,
  WIDTH,
} from "./tuning";

/** An ocean where nothing happens unless the test makes it. */
const quiet = () => ({
  food: Infinity,
  tide: Infinity,
  visit: Infinity,
  famine: Infinity,
  swarm: Infinity,
});
const PLAIN = { tails: 0, aware: false, wary: false, splitting: null };
const UNMET = { metPredator: false, metPoison: false, famineUntil: 0 };
const RED_TRIANGLE: Body = { colors: ["red"], sockets: ["triangle"], ...PLAIN };
const BLUE_TRIANGLE: Body = { colors: ["blue"], sockets: ["triangle"], ...PLAIN };
const RED_CIRCLE: Body = { colors: ["red"], sockets: ["circle"], ...PLAIN };
const RED_BLUE: Body = { colors: ["red", "blue"], sockets: ["triangle"], ...PLAIN };
const MENU: FoodKind[] = [
  { color: "red", shape: "triangle" },
  { color: "blue", shape: "triangle" },
  { color: "blue", shape: "circle" },
];
test("only a match of both color and shape gets in", () => {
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

test("mutations: nothing until a second food, then colors, then shapes", () => {
  const kinds = (body: Body, menu: FoodKind[]) => mutations(body, menu, UNMET).map(kindOf).sort();
  expect(kinds(RED_TRIANGLE, MENU.slice(0, 1))).toEqual([]);
  expect(kinds(RED_TRIANGLE, MENU.slice(0, 2))).toEqual(
    [kindOf(BLUE_TRIANGLE), kindOf(RED_BLUE)].sort(),
  );
  expect(mutations(RED_TRIANGLE, MENU, UNMET).every((b) => b.sockets.length === 1)).toBe(true);
  expect(mutations(RED_BLUE, MENU, UNMET).some((b) => b.sockets.length === 2)).toBe(true);
});

test("a full blob splits into two, both changed if it was asked to", () => {
  const world = newWorld(seeded(1));
  world.food = [];
  const [splits, changes] = world.blobs;
  world.blobs = [splits!, changes!];
  splits!.energy = changes!.energy = fullAt(RED_TRIANGLE) + 1;
  orderChange(world, changes!.id, BLUE_TRIANGLE);
  step(world, 1 / 30);
  expect(world.blobs.map((b) => kindOf(b.body)).sort()).toEqual(
    [BLUE_TRIANGLE, BLUE_TRIANGLE, RED_TRIANGLE, RED_TRIANGLE].map(kindOf).sort(),
  );
});

test("budding and vacuoles are offered from the first famine on, and one can replace the other", () => {
  const offered = (body: Body, famineUntil: number) =>
    mutations(body, MENU, { ...UNMET, famineUntil })
      .filter((next) => next.splitting !== body.splitting)
      .map((next) => next.splitting);
  expect(offered(RED_TRIANGLE, 0)).toEqual([]);
  expect(offered(RED_TRIANGLE, 9)).toEqual(["budding", "vacuole"]);
  expect(offered({ ...RED_TRIANGLE, splitting: "budding" }, 9)).toEqual(["vacuole", null]);

  const world = newWorld(seeded(1));
  world.next = { ...quiet(), famine: 0 };
  expect(offersFor(world, RED_TRIANGLE)).toEqual([]);
  step(world, 1 / 30);
  // They take their turn on the one card for body parts.
  Object.assign(world, { metPredator: true, metPoison: true });
  const drawn = new Set<string>();
  for (let i = 0; i < 100; i++) {
    world.offers.clear();
    const offers = offersFor(world, RED_TRIANGLE);
    expect(offers).toHaveLength(1);
    drawn.add(kindOf(offers[0]!));
  }
  expect([...drawn].sort()).toEqual(["R-T-1", "R-T-A", "R-T-B", "R-T-V", "R-T-W"]);
});

test("budding splits sooner and a vacuole later, and no change makes energy from nothing", () => {
  const ways = [null, "budding", "vacuole"] as const;
  const [plain, budding, vacuole] = ways.map((splitting) => fullAt({ ...RED_TRIANGLE, splitting }));
  expect(budding).toBeLessThan(plain!);
  expect(vacuole).toBeGreaterThan(plain!);
  for (const from of ways)
    for (const to of ways) {
      const world = newWorld(seeded(1));
      Object.assign(world, { food: [], next: quiet() });
      const blob = world.blobs[0]!;
      world.blobs = [blob];
      blob.body = { ...RED_TRIANGLE, splitting: from };
      if (from !== to) orderChange(world, blob.id, { ...RED_TRIANGLE, splitting: to });
      blob.energy = splitsAt(blob) - 0.1;
      step(world, 1 / 30);
      expect(world.blobs).toHaveLength(1);
      const before = (blob.energy = splitsAt(blob) + 0.1);
      step(world, 1 / 30);
      expect(world.blobs.map((b) => b.body.splitting)).toEqual([to, to]);
      expect(world.blobs.reduce((sum, b) => sum + b.energy, 0)).toBeLessThan(before);
    }
});

test("without a bite, a new vacuole blob outlasts any ordinary famine and a new bud not even an average one", () => {
  const [shortest, longest] = FAMINE_STAY;
  const lasts = (energy: number) => energy / upkeep(RED_TRIANGLE);
  expect(lasts(VACUOLE_ENERGY)).toBeGreaterThan(longest);
  expect(lasts(BUD_ENERGY)).toBeLessThan((shortest + longest) / 2);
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

test("a predator eats every color it wears, and never any other", () => {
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

test("each moment is heard once, and a blob that is eaten isn't also a death", () => {
  const world = newWorld(seeded(1));
  Object.assign(world, { food: [], next: quiet() });
  const [prey, starves, splits, changes] = world.blobs;
  world.blobs = [prey!, starves!, splits!, changes!];
  Object.assign(prey!, { x: 1000, y: 450 });
  for (const [i, blob] of [starves!, splits!, changes!].entries())
    Object.assign(blob, { x: 100 + i * 100, y: 100, body: BLUE_TRIANGLE });
  world.predators = [{ x: 1000, y: 450, heading: 0, colors: ["red"], digesting: 0, until: 60 }];
  starves!.energy = 0;
  splits!.energy = changes!.energy = fullAt(BLUE_TRIANGLE) + 1;
  orderChange(world, changes!.id, RED_TRIANGLE);
  step(world, 1 / 30);
  expect(world.cues.sort()).toEqual(["death", "eaten", "evolved", "split"]);
  step(world, 1 / 30);
  expect(world.cues).toEqual([]);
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
    world.next = quiet();
    world.menu = (["triangle", "circle"] as const).map((shape) => ({
      color: "red",
      shape,
      here: true,
      until: Infinity,
      heading: 0,
      pace: 47,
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

test("tails and awareness are offered once a predator has shown them", () => {
  const parts = (met: boolean) =>
    mutations(RED_TRIANGLE, MENU, { ...UNMET, metPredator: met }).filter(
      (next) => next.tails || next.aware,
    );
  expect(parts(false)).toEqual([]);
  expect(parts(true).map(({ tails, aware }) => [tails, aware])).toEqual([
    [0, true],
    [1, false],
  ]);
  // A change of diet keeps the parts it already has.
  const seer: Body = { ...RED_TRIANGLE, tails: 1, aware: true };
  expect(
    mutations(seer, MENU, { ...UNMET, metPredator: true }).filter(
      (next) => next.tails === 1 && next.aware,
    ),
  ).not.toEqual([]);
});

/** How many of twelve get eaten while a predator hunts for 30 seconds, over several oceans. */
function eaten(body: Body, colors: Color[] = ["red"]) {
  let total = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const world = newWorld(seeded(seed));
    world.next = quiet();
    world.menu[0]!.until = Infinity;
    world.blobs = [];
    for (let i = 0; i < 12; i++)
      // The outer ones start against the walls.
      addBlob(world, 40 + (i % 4) * 640, 40 + Math.floor(i / 4) * 410, body);
    const hunter = { x: 1000, y: 450, heading: 0, colors, digesting: 0, until: 30 };
    world.predators = [hunter];
    for (let i = 0; i < 30 * 30; i++) {
      const before = hunter.digesting;
      step(world, 1 / 30);
      if (hunter.digesting > before) total++;
    }
  }
  return total;
}

test("seeing a predator helps, and seeing it with fast tails helps most", () => {
  const blind = eaten(RED_TRIANGLE);
  const slow = eaten({ ...RED_TRIANGLE, aware: true });
  const fast = eaten({ ...RED_TRIANGLE, aware: true, tails: 2 });
  expect(slow).toBeLessThan(blind);
  expect(slow).toBeGreaterThan(0);
  expect(fast).toBeLessThan(slow / 2);
  // Tails without awareness are no protection.
  expect(eaten({ ...RED_TRIANGLE, tails: 2 })).toBeGreaterThan(slow);
});

test("an aware blob only fears predators that eat its colors", () => {
  const scared = (colors: Color[]) => {
    const world = newWorld(seeded(1));
    world.blobs = [];
    const blob = addBlob(world, 1000, 450, { ...RED_TRIANGLE, aware: true });
    world.predators = [{ x: 1150, y: 450, heading: 0, colors, digesting: 0, until: 60 }];
    step(world, 1 / 30);
    return blob.threat !== null;
  };
  expect(scared(["red", "blue"])).toBe(true);
  expect(scared(["yellow"])).toBe(false);
});

test("cilia are offered once poison has been about", () => {
  const offered = (metPoison: boolean) =>
    mutations(RED_TRIANGLE, MENU, { ...UNMET, metPoison }).filter((next) => next.wary).length;
  expect(offered(false)).toBe(0);
  expect(offered(true)).toBe(1);
  const world = newWorld(seeded(1));
  world.next = { ...quiet(), tide: 0 };
  step(world, 1 / 30);
  expect(world.metPoison).toBe(false); // One food only, so no tide can start.
  world.next.tide = 0;
  world.menu.push({ ...world.menu[0]!, color: "blue" });
  step(world, 1 / 30);
  expect(world.metPoison).toBe(true);
});

test("cilia bristle at poison it would eat, and it takes the food instead", () => {
  const meet = (body: Body, color: Color = "red") => {
    const world = newWorld(seeded(1));
    world.next = quiet();
    world.menu[0]!.here = false;
    world.menu[0]!.until = Infinity;
    world.blobs = [];
    const blob = addBlob(world, 1000, 450, body);
    const still = { shape: "triangle", vx: 0, vy: 0, spin: 0 } as const;
    world.food = [
      { ...still, x: 1040, y: 450, color, poison: true },
      { ...still, x: 1090, y: 450, color: "red", poison: false },
    ];
    step(world, 1 / 30);
    const bristling = blob.poison !== null;
    const bites = new Set<string>();
    for (let i = 0; i < 5 * 30; i++) {
      step(world, 1 / 30);
      for (const { kind } of world.puffs) bites.add(kind);
    }
    return { bristling, bites: [...bites] };
  };
  expect(meet({ ...RED_TRIANGLE, wary: true })).toEqual({ bristling: true, bites: ["meal"] });
  expect(meet({ ...RED_TRIANGLE, wary: true }, "blue").bristling).toBe(false);
  expect(meet(RED_TRIANGLE).bites).toContain("poison");
});

test("a fast wave feeds the fast", () => {
  const meals = (tails: number) => {
    let total = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const world = newWorld(seeded(seed));
      world.next = quiet();
      Object.assign(world.menu[0]!, { until: Infinity, pace: 95 });
      world.food = [];
      world.blobs = [];
      const blob = addBlob(world, 1000, 450, { ...RED_TRIANGLE, tails });
      for (let i = 0; i < 90 * 30; i++) {
        blob.energy = 2; // Neither starves nor splits.
        step(world, 1 / 30);
        if (blob.mouths[0]!.left > 1.49) total++;
      }
    }
    return total;
  };
  expect(meals(2)).toBeGreaterThan(meals(0) * 1.2);
});

test("body parts burn more energy while they are in use", () => {
  /** Energy burned in one second, with food just out of reach or a predator nearby. */
  const burned = (body: Body, near: "nothing" | "food" | "predator" | "poison") => {
    const world = newWorld(seeded(1));
    world.next = quiet();
    world.menu[0]!.here = false;
    world.menu[0]!.until = Infinity;
    world.food = [];
    world.blobs = [];
    const blob = addBlob(world, 1000, 450, body);
    if (near === "food")
      world.food = [
        { x: 1160, y: 450, color: "red", shape: "triangle", vx: 0, vy: 0, spin: 0, poison: false },
      ];
    if (near === "poison")
      world.food = [
        { x: 1070, y: 450, color: "red", shape: "triangle", vx: 0, vy: 0, spin: 0, poison: true },
      ];
    if (near === "predator")
      world.predators = [{ x: 1180, y: 450, heading: 0, colors: ["red"], digesting: 9, until: 60 }];
    for (let i = 0; i < 30; i++) step(world, 1 / 30);
    return 2 - blob.energy;
  };
  const tailed: Body = { ...RED_TRIANGLE, tails: 2 };
  const aware: Body = { ...RED_TRIANGLE, aware: true };
  expect(burned(RED_TRIANGLE, "food")).toBeCloseTo(burned(RED_TRIANGLE, "nothing"));
  expect(burned(tailed, "food")).toBeGreaterThan(burned(tailed, "nothing") * 1.5);
  expect(burned(aware, "predator")).toBeGreaterThan(burned(aware, "nothing") * 1.5);
  const wary: Body = { ...RED_TRIANGLE, wary: true };
  expect(burned(wary, "poison")).toBeGreaterThan(burned(wary, "nothing") * 1.2);
  // Even at rest they are not quite free.
  expect(burned(tailed, "nothing")).toBeGreaterThan(burned(RED_TRIANGLE, "nothing"));
});

test("a famine thins all food, and it recovers", () => {
  const arrivals = (famine: boolean) => {
    const world = newWorld(seeded(1));
    world.next = quiet();
    world.menu[0]!.until = Infinity;
    world.blobs = [];
    world.food = [];
    world.famineUntil = famine ? 20 : 0;
    const counts: number[] = [];
    for (const until of [20, 40]) {
      const seen = new Set<object>();
      while (world.time < until) {
        step(world, 1 / 30);
        for (const food of world.food) seen.add(food);
      }
      counts.push(seen.size);
      world.food = [];
    }
    return counts;
  };
  const [thin, after] = arrivals(true);
  const [usual] = arrivals(false);
  expect(thin).toBeGreaterThan(0);
  expect(thin).toBeLessThan(usual! * 0.4);
  expect(after).toBeGreaterThan(usual! * 0.6);
});

test("a swarm comes in one pack, and always leaves some color safe", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const world = newWorld(seeded(seed));
    world.next = { ...quiet(), swarm: 1 };
    while (!world.predators.length) step(world, 1 / 30);
    const [first, ...rest] = world.predators;
    expect(rest.length).toBeGreaterThanOrEqual(3);
    expect(first!.colors.length).toBeLessThan(3);
    for (const hunter of rest)
      expect([hunter.colors, hunter.until]).toEqual([first!.colors, first!.until]);
  }
});

test("famines get longer and swarms bigger with the ocean's age, without end", () => {
  const at = (time: number) => {
    const world = newWorld(seeded(1));
    Object.assign(world, { time, blobs: [], next: { ...quiet(), famine: time, swarm: time } });
    step(world, 1 / 30);
    return { famine: world.famineUntil - world.time, swarm: world.predators.length };
  };
  const usual = at(0);
  expect(at(CALM - 1).famine).toBeCloseTo(usual.famine);
  expect(at(CALM - 1).swarm).toBe(usual.swarm);
  for (const times of [2, 3, 50]) {
    const later = at(CALM + (times - 1) * HARSHER_EVERY);
    expect(later.famine / usual.famine).toBeCloseTo(times, 1);
    expect(later.swarm / usual.swarm).toBeCloseTo(times, 1);
  }
});

test("a species that comes back after dying out keeps its id and its history", () => {
  const world = newWorld(seeded(1));
  world.next = quiet();
  world.food = [];
  world.menu = [];
  world.blobs = [];
  const second = () => {
    for (let i = 0; i < 31; i++) step(world, 1 / 30);
  };
  const survivor = addBlob(world, 1500, 500, RED_TRIANGLE);
  survivor.energy = 3.9;
  const body = { ...RED_BLUE, tails: 2, aware: true, wary: true };
  const first = addBlob(world, 500, 500, body);
  second();
  first.energy = 0;
  second();
  addBlob(world, 500, 500, structuredClone(body));
  second();
  expect(world.history.slice(1).map(({ counts }) => counts.get("RB-T-2AW") ?? 0)).toEqual([
    1, 0, 1,
  ]);
  expect([...world.species.keys()]).toEqual(["R-T", "RB-T-2AW"]);
  for (const { total, counts } of world.history)
    expect([...counts.values()].reduce((a, b) => a + b, 0)).toBe(total);

  for (const blob of world.blobs) blob.energy = 0;
  second();
  second();
  expect(world.history.length).toBe(5);
  expect(world.history.at(-1)!.total).toBe(0);
});

test("eyespots find food farther off", () => {
  const found = (aware: boolean) => {
    const world = newWorld(seeded(1));
    world.next = quiet();
    world.menu[0]!.here = false;
    world.menu[0]!.until = Infinity;
    world.blobs = [];
    const blob = addBlob(world, 1000, 450, { ...RED_TRIANGLE, aware });
    blob.heading = Math.PI;
    const still = { shape: "triangle", color: "red", vx: 0, vy: 0, spin: 0 } as const;
    world.food = [{ ...still, x: 1200, y: 450, poison: false }];
    for (let i = 0; i < 10 * 30; i++) step(world, 1 / 30);
    return !world.food.length;
  };
  expect(found(true)).toBe(true);
  expect(found(false)).toBe(false);
});

test("a split makes both halves a new generation, and only a change adds to the line", () => {
  const world = newWorld(seeded(1));
  Object.assign(world, { blobs: [], food: [], next: quiet() });
  const blob = addBlob(world, 500, 500, RED_TRIANGLE);
  const split = () => {
    blob.energy = fullAt(blob.body) + 1;
    step(world, 0.001);
    return world.blobs.at(-1)!;
  };

  const first = split();
  expect([blob.generation, first.generation]).toEqual([2, 2]);
  expect(first.line).toEqual([{ body: RED_TRIANGLE, generation: 1 }]);

  orderChange(world, blob.id, RED_CIRCLE);
  const second = split();
  expect(second.generation).toBe(3);
  expect(second.line).toEqual([
    { body: RED_TRIANGLE, generation: 1 },
    { body: RED_CIRCLE, generation: 3 },
  ]);
  expect(first.line).toHaveLength(1);
});

test("every split counts as one spawn, and the census keeps count", () => {
  const { world } = play(4, 3, adapt);
  // Every id ever given out, less the blobs the ocean opened with.
  expect(world.spawns).toBe(world.nextId - 1 - START_BLOBS);
  expect(world.spawns).toBeGreaterThan(0);
  const byKind = [...world.spawnsBy];
  expect(byKind.length).toBeGreaterThan(1);
  expect(byKind.reduce((sum, [, count]) => sum + count, 0)).toBe(world.spawns);
  for (const [kind] of byKind) expect(world.species.has(kind)).toBe(true);
  const counted = world.history.map(({ spawns }) => spawns);
  expect(counted).toEqual(counted.toSorted((a, b) => a - b));
  // A species' running count never drops, even once it has died out.
  for (const [kind] of byKind) {
    const line = world.history.map(({ spawnsBy }) => spawnsBy.get(kind) ?? 0);
    expect(line).toEqual(line.toSorted((a, b) => a - b));
  }
});
