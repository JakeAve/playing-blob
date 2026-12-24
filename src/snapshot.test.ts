import { expect, test } from "vite-plus/test";
import linkV1 from "./fixtures/link-v1.txt?raw";
import saveV1 from "./fixtures/save-v1.json";
import { adapt, play } from "./play";
import { bodyOf, COLORS, kindOf, living, SHAPES, SPLITTINGS, step, type World } from "./sim";
import { fromLink, fromSave, pack, toLink, toSave, unpack } from "./snapshot";
import { OFFERS_LAST, STEP } from "./tuning";

const json = (value: unknown): unknown => JSON.parse(JSON.stringify(value));
const highest = ({ history }: World) => Math.max(...history.map(({ total }) => total));

/** Everything a snapshot promises to keep, one value per line. */
function kept(world: World) {
  const { width, height, time, menu, menuChanged, tide, predators } = world;
  const { metPredator, metPoison, next, famineUntil, spawns } = world;
  const all = {
    width,
    height,
    time,
    menu,
    menuChanged,
    tide,
    predators,
    metPredator,
    metPoison,
    next,
    famineUntil,
    spawns,
    spawnsBy: [...world.spawnsBy],
    blobs: world.blobs.map(({ x, y, heading, body, energy, change, generation, line }) => {
      return {
        generation,
        line,
        x,
        y,
        heading,
        body,
        energy,
        change,
      };
    }),
    food: world.food.map(({ x, y, vx, vy, color, shape, poison }) => {
      return {
        x,
        y,
        vx,
        vy,
        color,
        shape,
        poison,
      };
    }),
    offers: living(world).map(({ id }) => [id, world.offers.get(id) ?? null]),
    // Sorted, because only the times matter, not the order they were written in.
    offered: [...world.offered]
      .filter(([key]) => living(world).some(({ id }) => key.startsWith(`${id}>`)))
      .sort(([a], [b]) => a.localeCompare(b)),
  };
  const values: [string, unknown][] = [];
  const walk = (path: string, value: unknown) => {
    if (value === null || typeof value !== "object") return void values.push([path, value]);
    if (Array.isArray(value)) values.push([`${path}.length`, value.length]);
    for (const [key, inner] of Object.entries(value)) walk(`${path}.${key}`, inner);
  };
  walk("world", all);
  return values;
}

function expectSame(copy: World, world: World) {
  const before = kept(world);
  const after = kept(copy);
  expect(after.map(([path]) => path)).toEqual(before.map(([path]) => path));
  const wrong = before.filter(([, value], i) => {
    const other = after[i]![1];
    if (value === other) return false;
    return !(
      typeof value === "number" &&
      typeof other === "number" &&
      Math.abs(value - other) < 0.051
    );
  });
  expect(wrong).toEqual([]);
}

test("a game comes back as it was, at any age and in any trouble", { timeout: 60_000 }, () => {
  const waiting = new Map<string, (world: World) => boolean>([
    ["the start", () => true],
    ["three minutes", ({ time }) => time >= 180],
    ["a tide", ({ tide }) => !!tide],
    ["a famine", ({ time, famineUntil }) => time < famineUntil],
    ["predators", ({ predators }) => predators.length > 0],
    ["a pending change", ({ blobs }) => blobs.some(({ change }) => change)],
  ]);
  const { world } = play(4, 30, adapt, (now) => {
    for (const [name, arrived] of waiting) {
      if (!arrived(now)) continue;
      waiting.delete(name);
      expectSame(unpack(json(pack(now))), now);
    }
  });
  expect([...waiting.keys()]).toEqual([]);
  expect(world.blobs.length).toBeGreaterThan(0);

  const length = world.history.length;
  const saved = toSave(world);
  expect(world.history.length).toBe(length);
  expect(saved.history.length).toBeLessThanOrEqual(302);
  const copy = fromSave(json(saved));
  expectSame(copy, world);
  expect([...copy.species]).toEqual([...world.species]);

  const again = fromSave(json(toSave(copy)));
  for (const { history } of [copy, again]) {
    for (const at of [0, -1]) {
      const { time, ...census } = world.history.at(at)!;
      expect(history.at(at)).toMatchObject(census);
      expect(history.at(at)!.time).toBeCloseTo(time, 1);
    }
  }
  expect(highest(copy)).toBe(highest(world));
  expect(highest(again)).toBe(highest(world));
  // Saved as changes only, and read back whole.
  expect(copy.history.at(-1)!.spawnsBy).toEqual(world.history.at(-1)!.spawnsBy);
  expect(again.history.at(-1)!.spawnsBy).toEqual(world.history.at(-1)!.spawnsBy);

  for (let i = 0; i < 60 / STEP; i++) step(copy, STEP);
  expect(copy.time).toBeCloseTo(world.time + 60, 1);
  expect(kept(copy).filter(([, value]) => Number.isNaN(value))).toEqual([]);
});

test("a new game's clocks that never come due survive, and a link has one census", () => {
  const { world } = play(1, 0);
  expect(world.next.famine).toBe(Infinity);
  const copy = unpack(json(pack(world)));
  expect(copy.next).toMatchObject({ tide: Infinity, visit: Infinity, famine: Infinity });
  expect(copy.menu[0]!.until).toBe(Infinity);
  expect(copy.tide).toBeNull();
  expect(copy.history).toEqual([
    { time: 0, total: 5, counts: new Map([["R-T", 5]]), spawns: 0, spawnsBy: new Map() },
  ]);
  expect(copy).toMatchObject({ puffs: [], cues: [], nextId: 6 });
});

// The file is a real save from version 1. Never remake it: it stands for the saves people have.
test("a save from version 1 still opens", () => {
  const world = fromSave(saveV1);
  expect(world).toMatchObject({
    time: 260.03,
    tide: { trait: "triangle", until: 284.73 },
    famineUntil: 293.56,
    next: { food: 273.28, tide: 411.71, visit: 300.91, famine: 538.28, swarm: 385.29 },
  });
  expect([...world.species.keys()]).toEqual(["R-T", "R-C", "R-C-W", "Y-T", "RY-T", "RY-TC"]);
  expect(world.blobs.length).toBe(145);
  expect(world.blobs.filter(({ change }) => change).length).toBe(2);
  expect(world.food.length).toBe(75);
  expect(world.predators.length).toBe(8);
  expect(world.predators[0]!.colors).toEqual(["blue", "yellow"]);
  expect(world.history.length).toBe(253);
  // It was made before offers ran out, so each set gets a full turn from here.
  expect(world.offers.size).toBeGreaterThan(0);
  for (const { until } of world.offers.values()) expect(until).toBe(world.time + OFFERS_LAST);
  // Saved before spawns were counted.
  expect(world.spawns).toBe(0);
});

// A repeat would stop the panel from drawing, and a crafted link can hold as many as it likes.
test("offers are trimmed to what the panel can show", () => {
  const kinds = ["R-C", "R-C", "R-S", "B-T", "Y-T", "RB-T"];
  const save = structuredClone(saveV1) as any;
  save.world.offers = [["R-T", kinds]];
  expect(fromSave(save).offers.get("R-T")!.bodies.map(kindOf)).toEqual([
    "R-C",
    "R-S",
    "B-T",
    "Y-T",
  ]);
});

test("a species id spells out its body", () => {
  const some = <T>(all: readonly T[]) =>
    Array.from({ length: 2 ** all.length - 1 }, (_, n) =>
      all.filter((__, i) => (n + 1) & (1 << i)),
    );
  for (const colors of some(COLORS))
    for (const sockets of some(SHAPES))
      for (const tails of [0, 1, 2])
        for (const aware of [false, true])
          for (const wary of [false, true])
            for (const splitting of [null, ...SPLITTINGS]) {
              const body = { colors, sockets, tails, aware, wary, splitting };
              expect(bodyOf(kindOf(body))).toEqual(body);
            }
  for (const kind of [
    "",
    "-",
    "R",
    "R-",
    "-T",
    "BR-T",
    "RR-T",
    "X-T",
    "R-T-",
    "R-T-0",
    "R-T-3",
    "R-T-BV",
  ])
    expect(() => bodyOf(kind), kind).toThrow();
});

test("damaged saves are refused", () => {
  type Damage = (save: any) => void;
  const damages: Damage[] = [
    (save) => (save.v = 2),
    (save) => (save.world.v = 2),
    (save) => delete save.v,
    (save) => delete save.world,
    (save) => delete save.world.blobs,
    (save) => delete save.world.tide,
    (save) => delete save.world.next.food,
    (save) => delete save.world.menu[0][3],
    (save) => (save.world.time = null),
    (save) => (save.world.width = 0),
    (save) => (save.world.height = 1e300),
    (save) => (save.world.blobs[0][0] = "12"),
    (save) => (save.world.blobs[0][3] = "R-X"),
    (save) => (save.world.blobs[0][5] = "nobody"),
    (save) => (save.world.blobs[0].length = 5),
    (save) => (save.world.food[0][2] = Infinity),
    (save) => (save.world.food[0][3] = NaN),
    (save) => (save.world.food[0][4] = "green"),
    (save) => (save.world.food[0][6] = 1),
    (save) => (save.world.tide = ["green", 9]),
    (save) => (save.world.predators = [[1, 1, 0, ["green"], 0, 9]]),
    (save) => (save.world.offers = [["R-T", ["R-X"]]]),
    (save) =>
      (save.world.lines = [
        [
          ["R-T", 1],
          ["R-C", 1],
        ],
      ]),
    (save) => (save.world.blobs = Array(5001).fill(save.world.blobs[0])),
    (save) => (save.world.food = Array(10001).fill(save.world.food[0])),
    (save) => (save.world.predators = Array(5001).fill([1, 1, 0, ["red"], 0, 9])),
    (save) => (save.world.menu = Array(10).fill(save.world.menu[0])),
    (save) => (save.species = []),
    (save) => (save.history = []),
    (save) => (save.history[0][0] = 1e6),
    (save) => (save.history[0][2] = 1),
    (save) => (save.history[0][3] = [["R-T", 1]]),
    (save) => save.history.at(-1).splice(1, 1, []),
  ];
  for (const damage of damages) {
    const save = structuredClone(saveV1);
    damage(save);
    expect(() => fromSave(save), String(damage)).toThrow();
  }
  for (const data of [null, undefined, 1, "save", [], {}]) {
    expect(() => fromSave(data)).toThrow();
    expect(() => unpack(data)).toThrow();
  }
});

/** A link made by hand, to hold what `toLink` never would. */
async function raw(data: unknown) {
  const stream = new Blob([JSON.stringify(data)])
    .stream()
    .pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  const text = btoa(String.fromCharCode(...bytes));
  return text.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

test("a game goes into a link and comes back, with or without a note", async () => {
  const { world } = play(4, 3, adapt);
  for (const note of [0, 1, null]) {
    const link = await toLink(world, note);
    expect(link).toMatch(/^[\w-]+$/);
    const moment = await fromLink(link);
    expect(moment.note).toBe(note);
    expectSame(moment.world, world);
  }
  await expect(toLink(world, 2)).rejects.toThrow();
});

test("a link from a brand-new ocean starts just after zero", async () => {
  const { world } = await fromLink(await toLink(play(1, 0).world, null));
  expect(world.time).toBe(0.01);
  expect(world.history).toMatchObject([{ time: 0.01, total: 5 }]);
});

// Never remake the file: it stands for the links people have sent.
test("a link from version 1 still opens", async () => {
  const { world, note } = await fromLink(linkV1);
  expect(note).toBe(0);
  expect(world.time).toBe(260.03);
  expect(world.blobs.length).toBe(145);
  expect(world.food.length).toBe(75);
  expect(world.predators.length).toBe(8);
});

test("oversized, cut off and damaged links are refused", async () => {
  const packed = { ...pack(play(1, 0).world), note: null };
  const many = <T>(count: number, one: T) => Array<T>(count).fill(one);
  const blob = packed.blobs[0]!;
  const food = [1, 1, 0, 0, "red", "triangle", false];
  const predator = [1, 1, 0, ["red"], 0, 9];
  const most = {
    ...packed,
    blobs: many(1000, blob),
    food: many(3000, food),
    predators: many(50, predator),
  };
  await expect(fromLink(await raw(most))).resolves.toBeDefined();

  const bad: [string, unknown][] = [
    ["blobs", { ...packed, blobs: many(1001, blob) }],
    ["food", { ...packed, food: many(3001, food) }],
    ["predators", { ...packed, predators: many(5001, predator) }],
    ["inflated size", { ...packed, padding: "a".repeat(200_000) }],
    ["note", { ...packed, note: 2 }],
    ["note", { ...packed, note: 0.5 }],
    ["note", { ...packed, note: "0" }],
    ["no note", { ...packed, note: undefined }],
    ["version", { ...packed, v: 2 }],
    ["nothing", null],
  ];
  for (const [what, data] of bad) await expect(fromLink(await raw(data)), what).rejects.toThrow();

  // Real and valid but for its length.
  const long = await raw({
    ...packed,
    padding: Array.from({ length: 2000 }, () => Math.random().toString(36)).join(""),
  });
  expect(long.length).toBeGreaterThan(20_000);
  await expect(fromLink(long)).rejects.toThrow("Link too long");
  await expect(fromLink(linkV1.slice(0, -10))).rejects.toThrow();
  const crowded = play(1, 0).world;
  crowded.blobs = many(1001, crowded.blobs[0]!);
  await expect(toLink(crowded, null)).rejects.toThrow();
});

test("an old ocean's huge swarm can still be saved and shared", async () => {
  const { world } = play(1, 0);
  // Ten hours in.
  world.time = world.history[0]!.time = 36_000;
  world.next.swarm = world.time;
  step(world, STEP);
  const swarm = world.predators.length;
  expect(swarm).toBeGreaterThan(400);
  expect(fromSave(json(toSave(world))).predators).toHaveLength(swarm);
  expect((await fromLink(await toLink(world, null))).world.predators).toHaveLength(swarm);
});
