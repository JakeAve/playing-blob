// An ocean as plain JSON and back, for saves and links. What comes in may be damaged or
// hostile, so every value is checked on the way: reading throws rather than guesses.

import {
  addBlob,
  bodyOf,
  COLORS,
  kindOf,
  living,
  newWorld,
  record,
  SHAPES,
  type Census,
  type Color,
  type Shape,
  type World,
} from "./sim";
import { DIET_OFFERS, OFFERS_LAST, PART_OFFERS } from "./tuning";
import { NOTES } from "./words";

/** Goes up only when old data can't be read any more. New fields get defaults instead. */
const VERSION = 1;

/** More than any real ocean holds. */
const MOST_BLOBS = 5000;
const MOST_FOOD = 10000;
/** Swarms grow with age, and one this big is more than two days away. */
const MOST_PREDATORS = 5000;
/** More than there are species: 49 diets, 12 sets of other parts and 3 ways to split. */
const MOST_LISTED = 2000;
/** Each living species remembers a few dozen changes at most. */
const MOST_OFFERED = 1e5;
const FOOD_KINDS = COLORS.length * SHAPES.length;
const LONGEST_SIDE = 1e5;
/** Past this, a clock is too coarse to notice a step. */
const LARGEST = 1e9;

/** A link comes from a stranger, so it gets tighter limits than a save. */
const LINK_CHARS = 20_000;
const LINK_BYTES = 200_000;
const LINK_BLOBS = 1000;
const LINK_FOOD = 3000;

/** A long history is saved as the busiest census in each of this many stretches of time. */
const STRETCHES = 300;

/** A time, or null for never: JSON has no Infinity. */
type Clock = number | null;

export type Packed = {
  v: number;
  width: number;
  height: number;
  time: number;
  /**
   * x, y, heading, species, energy, the species it will change to, generation, which of `lines` is
   * its family. Early saves stop before generation.
   */
  blobs: [number, number, number, string, number, string | null, number?, number?][];
  /** Each family line once, however many blobs share it: species, first generation to have it. */
  lines?: [string, number][][];
  /** x, y, vx, vy, color, shape, poison. */
  food: [number, number, number, number, Color, Shape, boolean][];
  /** color, shape, here, until, heading, pace. */
  menu: [Color, Shape, boolean, Clock, number, number][];
  menuChanged: number;
  tide: [Color | Shape, number] | null;
  /** x, y, heading, colors, digesting, until. */
  predators: [number, number, number, Color[], number, number][];
  metPredator: boolean;
  metPoison: boolean;
  next: Record<keyof World["next"], Clock>;
  famineUntil: number;
  /** For living species only: species, what it is offered, until when. Early saves have no until. */
  offers: [string, string[], Clock?][];
  /** For living species only: species, change, when it was last on show. */
  offered?: [string, string, number][];
  /** Early saves don't count these. */
  spawns?: number;
  spawnsBy?: [string, number][];
};

export type Saved = {
  v: number;
  /** When it was last played, in milliseconds since 1970. */
  played: number;
  world: Packed;
  /** In order of first appearance, which decides their colors in History. */
  species: string[];
  /**
   * time, how many of each species, spawns so far, spawns so far by species where that has changed
   * since the entry before. Early saves stop before spawns.
   */
  history: [number, [string, number][], number?, [string, number][]?][];
};

/** To a tenth, for places and speeds. */
const tenth = (value: number) => Math.round(value * 10) / 10;
/** To a hundredth, for times, angles and energy. */
const fine = (value: number) => Math.round(value * 100) / 100;
const clock = (time: number): Clock => (time === Infinity ? null : fine(time));

export function pack(world: World): Packed {
  const { next, tide, offers, offered } = world;
  const alive = living(world);
  const ids = new Set(alive.map(({ id }) => id));
  // Twins share one line, so each is written once.
  const lines = new Map(
    [...new Set(world.blobs.map(({ line }) => line))].map((line, i) => [line, i]),
  );
  return {
    v: VERSION,
    width: tenth(world.width),
    height: tenth(world.height),
    time: fine(world.time),
    blobs: world.blobs.map(({ x, y, heading, body, energy, change, generation, line }) => [
      tenth(x),
      tenth(y),
      fine(heading),
      kindOf(body),
      fine(energy),
      change && kindOf(change),
      generation,
      lines.get(line),
    ]),
    lines: [...lines.keys()].map((line) =>
      line.map(({ body, generation }): [string, number] => [kindOf(body), generation]),
    ),
    food: world.food.map(({ x, y, vx, vy, color, shape, poison }) => [
      tenth(x),
      tenth(y),
      tenth(vx),
      tenth(vy),
      color,
      shape,
      poison,
    ]),
    menu: world.menu.map(({ color, shape, here, until, heading, pace }) => [
      color,
      shape,
      here,
      clock(until),
      fine(heading),
      tenth(pace),
    ]),
    menuChanged: fine(world.menuChanged),
    tide: tide && [tide.trait, fine(tide.until)],
    predators: world.predators.map(({ x, y, heading, colors, digesting, until }) => [
      tenth(x),
      tenth(y),
      fine(heading),
      [...colors],
      fine(digesting),
      fine(until),
    ]),
    metPredator: world.metPredator,
    metPoison: world.metPoison,
    next: {
      food: clock(next.food),
      tide: clock(next.tide),
      visit: clock(next.visit),
      famine: clock(next.famine),
      swarm: clock(next.swarm),
    },
    famineUntil: fine(world.famineUntil),
    offers: alive.flatMap(({ id }): Packed["offers"] => {
      const held = offers.get(id);
      return held ? [[id, held.bodies.map(kindOf), clock(held.until)]] : [];
    }),
    offered: [...offered].flatMap(([key, at]): NonNullable<Packed["offered"]> => {
      const [parent = "", change = ""] = key.split(">");
      return ids.has(parent) ? [[parent, change, fine(at)]] : [];
    }),
    spawns: world.spawns,
    spawnsBy: [...world.spawnsBy],
  };
}

function number(value: unknown, low = -LARGEST, high = LARGEST): number {
  if (typeof value !== "number" || !(value >= low && value <= high))
    throw new Error(`Not a number that fits: ${String(value)}`);
  return value;
}
const time = (value: Clock) => (value === null ? Infinity : number(value));
function flag(value: unknown): boolean {
  if (typeof value !== "boolean") throw new Error(`Not true or false: ${String(value)}`);
  return value;
}
function oneOf<T>(known: readonly T[], value: T): T {
  if (!known.includes(value)) throw new Error(`Unknown trait: ${String(value)}`);
  return value;
}
function list<T>(value: T[], most: number): T[] {
  if (!Array.isArray(value) || value.length > most) throw new Error("Not a list that fits");
  return value;
}
function checkVersion({ v }: { v: number }) {
  if (v !== VERSION) throw new Error(`Can't read version ${String(v)}`);
}

export function unpack(data: unknown): World {
  // Only a claim about its shape: everything taken from it below is checked.
  const packed = data as Packed;
  checkVersion(packed);
  const { tide, next } = packed;
  const size = {
    width: number(packed.width, 1, LONGEST_SIDE),
    height: number(packed.height, 1, LONGEST_SIDE),
  };
  const world: World = {
    ...newWorld(Math.random, size),
    time: number(packed.time, 0),
    nextId: 1,
    blobs: [],
    food: list(packed.food, MOST_FOOD).map(([x, y, vx, vy, color, shape, poison]) => ({
      x: number(x),
      y: number(y),
      vx: number(vx),
      vy: number(vy),
      color: oneOf(COLORS, color),
      shape: oneOf(SHAPES, shape),
      spin: Math.random() * Math.PI * 2,
      poison: flag(poison),
    })),
    menu: list(packed.menu, FOOD_KINDS).map(([color, shape, here, until, heading, pace]) => ({
      color: oneOf(COLORS, color),
      shape: oneOf(SHAPES, shape),
      here: flag(here),
      until: time(until),
      heading: number(heading),
      pace: number(pace, 0),
    })),
    menuChanged: number(packed.menuChanged),
    tide:
      tide === null
        ? null
        : { trait: oneOf([...COLORS, ...SHAPES], tide[0]), until: number(tide[1]) },
    predators: list(packed.predators, MOST_PREDATORS).map(
      ([x, y, heading, colors, digesting, until]) => ({
        x: number(x),
        y: number(y),
        heading: number(heading),
        colors: list(colors, COLORS.length).map((color) => oneOf(COLORS, color)),
        digesting: number(digesting),
        until: number(until),
      }),
    ),
    metPredator: flag(packed.metPredator),
    metPoison: flag(packed.metPoison),
    next: {
      food: time(next.food),
      tide: time(next.tide),
      visit: time(next.visit),
      famine: time(next.famine),
      swarm: time(next.swarm),
    },
    famineUntil: number(packed.famineUntil),
    offers: new Map(
      list(packed.offers, MOST_LISTED).map(([kind, kinds, until]) => [
        kindOf(bodyOf(kind)),
        {
          // Trimmed, not refused: the panel lists each once, and the numbers may come down.
          bodies: [...new Set(list(kinds, MOST_LISTED))]
            .slice(0, DIET_OFFERS + PART_OFFERS)
            .map(bodyOf),
          until: until === undefined ? number(packed.time, 0) + OFFERS_LAST : time(until),
        },
      ]),
    ),
    offered: new Map(
      list(packed.offered ?? [], MOST_OFFERED).map(([parent, change, at]) => [
        `${kindOf(bodyOf(parent))}>${kindOf(bodyOf(change))}`,
        number(at, 0),
      ]),
    ),
    species: new Map(),
    history: [],
    spawns: number(packed.spawns ?? 0, 0),
    spawnsBy: new Map(
      list(packed.spawnsBy ?? [], MOST_LISTED).map(([kind, count]) => [
        kindOf(bodyOf(kind)),
        number(count, 1),
      ]),
    ),
  };
  const lines = list(packed.lines ?? [], MOST_BLOBS).map((line) => {
    let last = 0;
    return list(line, MOST_LISTED).map(([kind, generation]) => {
      // Each change comes in a later generation than the one before.
      const at = number(generation, last + 1);
      last = at;
      return { body: bodyOf(kind), generation: at };
    });
  });
  for (const [x, y, heading, kind, energy, change, generation, at] of list(
    packed.blobs,
    MOST_BLOBS,
  )) {
    const blob = addBlob(world, number(x), number(y), bodyOf(kind));
    blob.heading = number(heading);
    blob.energy = number(energy);
    blob.change = change === null ? null : bodyOf(change);
    if (generation === undefined) continue;
    blob.generation = number(generation, 1);
    const line = lines[number(at, 0)];
    if (!line?.length) throw new Error(`No such family line: ${String(at)}`);
    blob.line = line;
  }
  // A link has no history, so this is all that is left of a species that has died out.
  for (const kind of world.spawnsBy.keys()) world.species.set(kind, bodyOf(kind));
  record(world);
  return world;
}

/** The first and last census, and the busiest of each stretch between. */
function thin(history: Census[]): Census[] {
  if (history.length <= STRETCHES) return history;
  const first = history[0]!;
  const last = history.at(-1)!;
  const busiest = new Map<number, Census>();
  for (const census of history.slice(1, -1)) {
    const along = (census.time - first.time) / (last.time - first.time);
    const stretch = Math.floor(along * STRETCHES);
    if (census.total > (busiest.get(stretch)?.total ?? -1)) busiest.set(stretch, census);
  }
  return [first, ...busiest.values(), last];
}

export function toSave(world: World): Saved {
  // Every species there has ever been is in every census, so only what moved is written.
  let before = new Map<string, number>();
  const moved = (now: Map<string, number>) => {
    const changes = [...now].filter(([kind, count]) => before.get(kind) !== count);
    before = now;
    return changes;
  };
  return {
    v: VERSION,
    played: Date.now(),
    world: pack(world),
    species: [...world.species.keys()],
    history: thin(world.history).map(({ time, counts, spawns, spawnsBy }) => [
      fine(time),
      [...counts],
      spawns,
      moved(spawnsBy),
    ]),
  };
}

export function fromSave(data: unknown): World {
  const saved = data as Saved;
  checkVersion(saved);
  const world = unpack(saved.world);
  const species = new Map(list(saved.species, MOST_LISTED).map((kind) => [kind, bodyOf(kind)]));
  let earliest = 0;
  let fewest = 0;
  const running = new Map<string, number>();
  const history = list(saved.history, MOST_LISTED).map(([at, kinds, spawns, byKind]): Census => {
    const counts = new Map<string, number>();
    let total = 0;
    for (const [kind, count] of list(kinds, MOST_LISTED)) {
      if (!species.has(kind)) throw new Error(`Not in the species list: ${String(kind)}`);
      counts.set(kind, number(count, 1));
      total += count;
    }
    earliest = number(at, earliest, world.time);
    fewest = number(spawns ?? 0, fewest, world.spawns);
    for (const [kind, count] of list(byKind ?? [], MOST_LISTED))
      running.set(kind, number(count, running.get(kind) ?? 1, world.spawnsBy.get(kind) ?? 0));
    return { time: earliest, total, counts, spawns: fewest, spawnsBy: new Map(running) };
  });
  // Nothing is counted after a census that found nobody.
  if (!history.length || (world.blobs.length && !history.at(-1)!.total))
    throw new Error("History doesn't fit the ocean");
  return Object.assign(world, { species, history });
}

/** Stops reading, and throws, once the result passes `most` bytes. */
async function through(
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
  most: number,
): Promise<Uint8Array> {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return new Uint8Array(await new Blob(parts).arrayBuffer());
    length += value.length;
    if (length > most) {
      await reader.cancel();
      throw new Error("Link too big");
    }
    parts.push(value);
  }
}

/** The part of a share link after `#m=`. Throws rather than make one that wouldn't open. */
export async function toLink(world: World, note: number | null): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify({ ...pack(world), note }));
  const small = await through(json, new CompressionStream("deflate-raw"), Infinity);
  const text = btoa(Array.from(small, (byte) => String.fromCharCode(byte)).join(""))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  await fromLink(text);
  return text;
}

export async function fromLink(text: string): Promise<{ world: World; note: number | null }> {
  if (text.length > LINK_CHARS) throw new Error("Link too long");
  const small = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (char) =>
    char.charCodeAt(0),
  );
  const json = await through(small, new DecompressionStream("deflate-raw"), LINK_BYTES);
  const { note, ...packed } = JSON.parse(new TextDecoder().decode(json)) as Packed & {
    note: number | null;
  };
  if (note !== null && !(Number.isInteger(note) && note in NOTES)) throw new Error("Unknown note");
  list(packed.blobs, LINK_BLOBS);
  list(packed.food, LINK_FOOD);
  list(packed.predators, MOST_PREDATORS);
  const world = unpack(packed);
  // An ocean is known as someone else's by a history that starts after zero.
  if (world.time === 0) world.time = world.history[0]!.time = 0.01;
  return { world, note };
}
