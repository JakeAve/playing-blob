// Pure ocean rules: no DOM, no canvas. All randomness comes from `world.rng`.
// Every number that sets the feel is in tuning.ts, never here.

import * as tune from "./tuning";
import type { Span } from "./tuning";

export const SHAPES = ["triangle", "circle", "square"] as const;
export type Shape = (typeof SHAPES)[number];
export const COLORS = ["red", "blue", "yellow"] as const;
export type Color = (typeof COLORS)[number];
/** Budding splits sooner into weaker blobs. A vacuole stores more, and splits later into stronger ones. */
export const SPLITTINGS = ["budding", "vacuole"] as const;
export type Splitting = (typeof SPLITTINGS)[number];
/**
 * Eats anything whose color is one of `colors` and whose shape is one of `sockets`.
 * Tails make it faster. An aware one senses predators coming and food from farther off, a wary
 * one senses poison.
 */
export type Body = {
  colors: Color[];
  sockets: Shape[];
  tails: number;
  aware: boolean;
  wary: boolean;
  /** Null on a blob that splits the ordinary way. */
  splitting: Splitting | null;
};
export type Rng = () => number;

export type Size = { width: number; height: number };

/** An ocean the shape of a window, always stored long side across, however a phone is held. */
export function sizeFor(across: number, down: number): Size {
  const ratio = Math.max(across, down) / Math.min(across, down);
  const height = Math.sqrt((tune.WIDTH * tune.HEIGHT) / ratio);
  return { width: height * ratio, height };
}

export type FoodKind = { color: Color; shape: Shape };
export type Food = FoodKind & {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  /** Settled as it drifts in. Nothing turns while you watch. */
  poison: boolean;
};
/** A food the ocean has had at least once. `here` while more keeps coming, from one side. */
export type Stock = FoodKind & { here: boolean; until: number; heading: number; pace: number };
/** For a while, everything of one color or one shape drifts in as poison. */
export type Tide = { trait: Color | Shape; until: number };
/** A body an ancestor took, and the generation that was first to have it. */
export type Ancestor = { body: Body; generation: number };
export type Blob = {
  id: number;
  /** How many splits lie between this blob and the founder it came from, counting the founder. */
  generation: number;
  /** Every body down the family, founder first. Twins share it, so it is replaced, never changed. */
  line: readonly Ancestor[];
  x: number;
  y: number;
  heading: number;
  body: Body;
  energy: number;
  /** What each socket is digesting, if anything. */
  mouths: { left: number; color: Color; poison: boolean }[];
  /** The body this blob and its twin take when it next fills up and splits. */
  change: Body | null;
  /** The predator it has seen and is fleeing. */
  threat: Predator | null;
  /** The nearest poison it senses and would otherwise have eaten. */
  poison: Food | null;
};
export type Predator = {
  x: number;
  y: number;
  heading: number;
  /** The only colors it eats. */
  colors: Color[];
  digesting: number;
  /** When it stops hunting and heads for the nearest edge. */
  until: number;
};
export type Puff = {
  x: number;
  y: number;
  age: number;
  kind: "meal" | "poison" | "death" | "birth";
};
/** How many of each species were alive at one moment. Absent means none. */
export type Census = {
  time: number;
  total: number;
  counts: Map<string, number>;
  spawns: number;
  spawnsBy: Map<string, number>;
};
/** A moment worth hearing. */
export type Cue = "meal" | "poison" | "split" | "evolved" | "death" | "eaten" | "arrives";
export type World = Size & {
  rng: Rng;
  time: number;
  nextId: number;
  blobs: Blob[];
  food: Food[];
  /** Drives the ocean's events alone, so nothing the player does can shift them. */
  luck: Rng;
  /** Every food in the ocean so far, newest last. */
  menu: Stock[];
  menuChanged: number;
  tide: Tide | null;
  predators: Predator[];
  metPredator: boolean;
  metPoison: boolean;
  /** When the next of each event is due. */
  next: { food: number; tide: number; visit: number; famine: number; swarm: number };
  /** Food stays thin until this time. */
  famineUntil: number;
  puffs: Puff[];
  /** What happened in the last step. */
  cues: Cue[];
  /** What each species is offered, and until when. */
  offers: Map<string, { bodies: Body[]; until: number }>;
  /** When each species' player last had each change on show. */
  offered: Map<string, number>;
  /** Every species so far by id, in order of first appearance. */
  species: Map<string, Body>;
  /** One census a second, ending with the one that finds nobody. */
  history: Census[];
  /** Blobs added by splitting, ever. The ones the ocean opens with don't count. */
  spawns: number;
  /** The same, by the species of the new blob. Absent means none. */
  spawnsBy: Map<string, number>;
};

/** Seedable RNG (mulberry32). */
/* oxlint-disable no-magic-numbers */
const SEEDS = 4294967296;
export function seeded(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / SEEDS;
  };
}
/* oxlint-enable no-magic-numbers */

export const eats = ({ colors, sockets }: Body, { color, shape }: FoodKind) =>
  colors.includes(color) && sockets.includes(shape);
/** A species id spelled out from its traits, like RB-T-2AWV, so the same traits always share one. */
export const kindOf = ({ colors, sockets, tails, aware, wary, splitting }: Body) => {
  const initials = (traits: string[]) => traits.map((trait) => trait[0]!.toUpperCase()).join("");
  const extra = `${tails || ""}${aware ? "A" : ""}${wary ? "W" : ""}${splitting ? initials([splitting]) : ""}`;
  return `${initials(colors)}-${initials(sockets)}${extra && `-${extra}`}`;
};
/** The body a species id spells out. Throws unless `kindOf` could have written it. */
export function bodyOf(kind: string): Body {
  const [colors = "", sockets = "", extra = ""] = kind.split("-");
  const spelled = (trait: string, initials: string) => initials.includes(trait[0]!.toUpperCase());
  const body: Body = {
    colors: COLORS.filter((color) => spelled(color, colors)),
    sockets: SHAPES.filter((shape) => spelled(shape, sockets)),
    tails: Number.parseInt(extra) || 0,
    aware: extra.includes("A"),
    wary: extra.includes("W"),
    splitting: SPLITTINGS.find((splitting) => spelled(splitting, extra)) ?? null,
  };
  const possible = body.colors.length && body.sockets.length && body.tails <= tune.MAX_TAILS;
  if (!possible || kindOf(body) !== kind) throw new Error(`No such species: ${kind}`);
  return body;
}
const extras = (body: Body) => body.colors.length + body.sockets.length - 2;
const parts = (body: Body) => body.tails + Number(body.aware) + Number(body.wary);
export const speedOf = (body: Body) => tune.BLOB_SPEED * (1 + tune.TAIL * body.tails);
/** Every extra part costs more to keep up. */
export const upkeep = (body: Body) =>
  tune.UPKEEP + tune.DIET_UPKEEP * extras(body) + tune.PART_UPKEEP * parts(body);
/** What each half of a split starts with. */
const birthEnergy = ({ splitting }: Body) =>
  splitting === "budding"
    ? tune.BUD_ENERGY
    : splitting === "vacuole"
      ? tune.VACUOLE_ENERGY
      : tune.BIRTH_ENERGY;
export const fullAt = (body: Body) => 2 * birthEnergy(body) + tune.DIET_FULL * extras(body);
/** When this blob splits. One that is changing also needs enough for two of its new species. */
export const splitsAt = ({ body, change }: Pick<Blob, "body" | "change">) =>
  Math.max(fullAt(body), change ? 2 * birthEnergy(change) : 0);
/** Blobs swell as they fill, so hunger is visible. */
export const radiusOf = (blob: Blob) =>
  tune.EMPTY_RADIUS + tune.SWELL * Math.max(0, Math.min(1, blob.energy / splitsAt(blob)));

/**
 * Every body one mutation away, using only what has been seen in the ocean: colors and
 * shapes from food, tails and awareness from predators, cilia from poison, budding and vacuoles
 * from famine.
 * Extra colors come first: a second socket needs a body with at least two colors.
 */
export function mutations(
  body: Body,
  menu: FoodKind[],
  { metPredator, metPoison, famineUntil }: Pick<World, "metPredator" | "metPoison" | "famineUntil">,
): Body[] {
  const { colors, sockets, tails, aware, wary, splitting } = body;
  const seenColors = COLORS.filter((color) => menu.some((food) => food.color === color));
  const seenShapes = SHAPES.filter((shape) => menu.some((food) => food.shape === shape));
  const found = new Map<string, Body>();
  const add = (change: Partial<Body>) => {
    const next = { ...body, ...change };
    next.colors = COLORS.filter((color) => next.colors.includes(color));
    next.sockets = SHAPES.filter((shape) => next.sockets.includes(shape));
    if (next.colors.length && next.sockets.length) found.set(kindOf(next), next);
  };
  for (const color of seenColors) {
    add({ colors: [...colors, color] });
    colors.forEach((_, i) => add({ colors: colors.with(i, color) }));
  }
  for (const shape of seenShapes) {
    if (colors.length > 1) add({ sockets: [...sockets, shape] });
    sockets.forEach((_, i) => add({ sockets: sockets.with(i, shape) }));
  }
  colors.forEach((_, i) => add({ colors: colors.toSpliced(i, 1) }));
  sockets.forEach((_, i) => add({ sockets: sockets.toSpliced(i, 1) }));
  if (metPredator) {
    add({ aware: !aware });
    if (tails < tune.MAX_TAILS) add({ tails: tails + 1 });
  }
  if (tails) add({ tails: tails - 1 });
  if (metPoison) add({ wary: !wary });
  if (famineUntil) for (const other of SPLITTINGS) add({ splitting: other });
  if (splitting) add({ splitting: null });
  found.delete(kindOf(body));
  return [...found.values()];
}

/**
 * Up to three changes of diet and one of body parts, so neither crowds out the other.
 * They last until one is used or their time is up. Whatever has gone longest without
 * being on show comes first, so every change gets its turn. Say when nobody is looking.
 */
export function offersFor(world: World, parent: Body, onShow = true): Body[] {
  const key = kindOf(parent);
  const seen = (next: Body) => `${key}>${kindOf(next)}`;
  const show = (bodies: Body[]) => {
    if (onShow) for (const next of bodies) world.offered.set(seen(next), world.time);
    return bodies;
  };
  const held = world.offers.get(key);
  if (held && world.time < held.until) return show(held.bodies);
  const pool = mutations(parent, world.menu, world);
  const draw = (from: Body[], count: number) => {
    const picked = from
      .map((next) => ({ next, at: world.offered.get(seen(next)) ?? -1, tie: world.rng() }))
      .sort((a, b) => a.at - b.at || a.tie - b.tie)
      .slice(0, count)
      .map(({ next }) => next);
    // In the pool's order, so a card that stays doesn't jump about.
    return from.filter((next) => picked.includes(next));
  };
  const samePart = (next: Body) =>
    parts(next) === parts(parent) && next.splitting === parent.splitting;
  const bodies = [
    ...draw(pool.filter(samePart), tune.DIET_OFFERS),
    ...draw(
      pool.filter((next) => !samePart(next)),
      tune.PART_OFFERS,
    ),
  ];
  // With nothing left over, a new set would be the same one, so this one stays.
  const until = bodies.length < pool.length ? world.time + tune.OFFERS_LAST : Infinity;
  world.offers.set(key, { bodies, until });
  return show(bodies);
}

/** Seconds of play until a species gets new offers. Infinity when there are none to come. */
export const offersLeft = (world: World, parent: Body) =>
  (world.offers.get(kindOf(parent))?.until ?? Infinity) - world.time;

/** Ask one blob to split into two changed blobs the next time it is full. */
export function orderChange(world: World, id: number, next: Body) {
  const blob = world.blobs.find((b) => b.id === id);
  if (!blob || blob.change) return;
  blob.change = next;
  world.offers.delete(kindOf(blob.body));
}

export function addBlob(world: World, x: number, y: number, form: Body): Blob {
  const blob: Blob = {
    id: world.nextId++,
    generation: 1,
    line: [{ body: form, generation: 1 }],
    x,
    y,
    heading: world.rng() * Math.PI * 2,
    body: form,
    energy: birthEnergy(form),
    mouths: form.sockets.map(() => ({ left: 0, color: "red", poison: false })),
    change: null,
    threat: null,
    poison: null,
  };
  world.blobs.push(blob);
  return blob;
}

/** How far off screen something must be to be out of sight. */
const outside = ({ width, height }: Size, { x, y }: { x: number; y: number }, by: number) =>
  x < -by || y < -by || x > width + by || y > height + by;

/** A point just past the edge, spread so that a drift this way covers the whole ocean evenly. */
function entry({ width, height }: Size, rng: Rng, heading: number, by: number) {
  const dx = Math.cos(heading);
  const dy = Math.sin(heading);
  const sides = Math.abs(dx) * height;
  return rng() * (sides + Math.abs(dy) * width) < sides
    ? { x: dx > 0 ? -by : width + by, y: rng() * height }
    : { x: rng() * width, y: dy > 0 ? -by : height + by };
}

/** Food drifts in past one edge and out past another. It never just appears. */
function addFood(world: World, { color, shape, heading, pace }: Stock) {
  const { rng } = world;
  const way = heading + between(rng, tune.STRAY);
  const speed = pace * between(rng, tune.RAGGED);
  const food: Food = {
    ...entry(world, rng, way, tune.FOOD_ENTERS),
    vx: Math.cos(way) * speed,
    vy: Math.sin(way) * speed,
    color,
    shape,
    spin: rng() * Math.PI * 2,
    poison: !!world.tide && has({ color, shape }, world.tide.trait),
  };
  world.food.push(food);
  return food;
}

const has = (kind: FoodKind, trait: Color | Shape) => kind.color === trait || kind.shape === trait;
const between = (rng: Rng, [low, high]: Span) => low + rng() * (high - low);
const pick = <T>(rng: Rng, items: T[]): T | undefined => items[Math.floor(rng() * items.length)];

/** How many times longer famines are, and bigger swarms are, in an ocean this old. */
export const harshness = (time: number) => 1 + Math.max(0, time - tune.CALM) / tune.HARSHER_EVERY;

/** How long a wave of food lasts, which way it drifts and how fast. None stops during the opening. */
const wave = ({ luck, time, metPredator }: Pick<World, "luck" | "time" | "metPredator">) => ({
  until: metPredator ? time + between(luck, tune.FOOD_STAY) : Infinity,
  heading: luck() * Math.PI * 2,
  pace: between(luck, metPredator ? tune.PACE : tune.EARLY_PACE),
});

/**
 * Foods, tides and predators come and go by chance. Must never read `world.blobs`.
 * The one mercy: some clean food is always drifting in somewhere.
 */
function chance(world: World) {
  const { luck, menu, next, time } = world;

  for (const food of menu) {
    if (time < food.until) continue;
    const others = menu.filter((f) => f !== food && f.here);
    food.here = food.here
      ? !others.some((f) => !(world.tide && has(f, world.tide.trait)))
      : others.length < tune.MOST_FOODS;
    if (food.here) Object.assign(food, wave(world));
    else food.until = time + between(luck, tune.FOOD_AWAY);
  }

  if (time >= next.food) {
    next.food = time + between(luck, tune.NEW_FOOD_GAP);
    // Always one step from a food already seen, so a single mutation reaches it.
    // The first newcomer is a new shape, the second a new color.
    const options = COLORS.flatMap((color) => SHAPES.map((shape) => ({ color, shape }))).filter(
      (kind) =>
        !menu.some((f) => f.color === kind.color && f.shape === kind.shape) &&
        menu.some(
          (f) =>
            (menu.length > 1 && f.shape === kind.shape) ||
            (menu.length !== 2 && f.color === kind.color),
        ),
    );
    const kind = menu.filter((f) => f.here).length < tune.MOST_FOODS && pick(luck, options);
    if (kind) {
      menu.push({ ...kind, here: true, ...wave(world) });
      world.menuChanged = time;
      const newcomers = menu.length - 1;
      if (newcomers === 1) {
        next.food = Infinity;
        next.tide = time + between(luck, tune.SHAPE_TO_TIDE);
      } else if (newcomers === 2) next.visit = time + between(luck, tune.COLOR_TO_VISIT);
      world.offers.clear();
    }
  }

  if (world.tide && time >= world.tide.until) world.tide = null;
  if (time >= next.tide) {
    const here = menu.filter((food) => food.here);
    const traits = [...COLORS, ...SHAPES].filter(
      (trait) => here.some((f) => has(f, trait)) && here.some((f) => !has(f, trait)),
    );
    const trait = pick(luck, traits);
    const until = time + between(luck, world.metPoison ? tune.TIDE_STAY : tune.FIRST_TIDE_STAY);
    next.tide = until + between(luck, tune.TIDE_GAP);
    if (trait) {
      world.tide = { trait, until };
      if (!world.metPoison) {
        world.metPoison = true;
        world.offers.clear();
        next.food = until + between(luck, tune.TIDE_TO_COLOR);
        next.tide = Infinity;
      }
    }
  }

  if (time >= next.famine) {
    if (!world.famineUntil) world.offers.clear();
    world.famineUntil = time + between(luck, tune.FAMINE_STAY) * harshness(time);
    next.famine = world.famineUntil + between(luck, tune.FAMINE_GAP);
  }

  if (time >= next.visit) {
    next.visit = time + between(luck, tune.VISIT_GAP);
    if (world.metPredator)
      sendPredators(world, 1, pick(luck, tune.PREDATOR_COLORS)!, tune.VISIT_STAY);
    else {
      world.metPredator = true;
      world.offers.clear();
      // A gentle one: a short stay, and one color that is already about.
      const seen = COLORS.filter((color) => menu.some((food) => food.color === color));
      sendPredators(world, 1, 1, tune.FIRST_VISIT_STAY, seen);
      // The opening is over. From here on, everything runs on its own clock.
      for (const food of menu) food.until = time + between(luck, tune.VISIT_TO_FOOD_STOP);
      next.tide = time + between(luck, tune.TIDE_GAP);
      next.famine = time + between(luck, tune.VISIT_TO_FAMINE);
      next.swarm = time + between(luck, tune.VISIT_TO_SWARM);
    }
  }
  if (time >= next.swarm) {
    next.swarm = time + between(luck, tune.SWARM_GAP);
    sendPredators(
      world,
      Math.round(pick(luck, tune.SWARM_SIZE)! * harshness(time)),
      pick(luck, tune.SWARM_COLORS)!,
      tune.SWARM_STAY,
    );
  }
}

/** A lone predator or a pack: same colors, same side, same time to leave. */
function sendPredators(
  world: World,
  size: number,
  count: number,
  stay: Span,
  from: readonly Color[] = COLORS,
) {
  const { luck, time, predators, cues } = world;
  const heading = luck() * Math.PI * 2;
  const colors = [...from];
  while (colors.length > count) colors.splice(Math.floor(luck() * colors.length), 1);
  const until = time + between(luck, stay);
  cues.push("arrives");
  for (let i = 0; i < size; i++)
    predators.push({
      ...entry(world, luck, heading, tune.PREDATOR_GONE),
      heading,
      colors,
      digesting: 0,
      until,
    });
}

export function newWorld(
  rng: Rng,
  { width, height }: Size = { width: tune.WIDTH, height: tune.HEIGHT },
): World {
  const luck = seeded(rng() * SEEDS);
  const world: World = {
    width,
    height,
    rng,
    luck,
    time: 0,
    nextId: 1,
    blobs: [],
    food: [],
    menu: [
      {
        color: "red",
        shape: "triangle",
        here: true,
        ...wave({ luck, time: 0, metPredator: false }),
      },
    ],
    menuChanged: 0,
    tide: null,
    predators: [],
    metPredator: false,
    metPoison: false,
    next: {
      food: between(luck, tune.FIRST_FOOD),
      tide: Infinity,
      visit: Infinity,
      famine: Infinity,
      swarm: Infinity,
    },
    famineUntil: 0,
    puffs: [],
    cues: [],
    offers: new Map(),
    offered: new Map(),
    species: new Map(),
    history: [],
    spawns: 0,
    spawnsBy: new Map(),
  };
  // The game opens on an ocean that has been drifting for a while already.
  for (let i = 0; i < tune.START_FOOD; i++)
    Object.assign(addFood(world, world.menu[0]!), { x: rng() * width, y: rng() * height });
  for (let i = 0; i < tune.START_BLOBS; i++)
    addBlob(world, tune.START_LEFT + i * tune.START_GAP, height * tune.START_DOWN, {
      colors: ["red"],
      sockets: ["triangle"],
      tails: 0,
      aware: false,
      wary: false,
      splitting: null,
    });
  record(world);
  return world;
}

/** Stretches the ocean, and everything in it, to a new shape: a turned phone, or a resized window. */
export function resize(world: World, { width, height }: Size) {
  const across = width / world.width;
  const down = height / world.height;
  for (const thing of [...world.blobs, ...world.food, ...world.predators, ...world.puffs]) {
    thing.x *= across;
    thing.y *= down;
  }
  Object.assign(world, { width, height });
}

export function record({ time, blobs, species, history, spawns, spawnsBy }: World) {
  const counts = new Map<string, number>();
  for (const { body } of blobs) {
    const id = kindOf(body);
    if (!species.has(id)) species.set(id, body);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  history.push({ time, total: blobs.length, counts, spawns, spawnsBy: new Map(spawnsBy) });
}

/** A species with blobs alive right now. */
export type Living = { id: string; body: Body; count: number };

/** Every living species, most blobs first. */
export function living({ blobs }: World): Living[] {
  const found = new Map<string, Living>();
  for (const { body } of blobs) {
    const id = kindOf(body);
    const species = found.get(id);
    if (species) species.count++;
    else found.set(id, { id, body, count: 1 });
  }
  return [...found.values()].sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}

/** The blob of a species that will split soonest, leaving any already due to change till last. */
export function fullest({ blobs }: World, id: string): Blob | undefined {
  const fullness = (blob: Blob) => blob.energy / splitsAt(blob);
  return blobs
    .filter((blob) => kindOf(blob.body) === id)
    .sort((a, b) => Number(!!a.change) - Number(!!b.change) || fullness(b) - fullness(a))[0];
}

function nearest<T extends { x: number; y: number }>(
  from: { x: number; y: number },
  items: T[],
  range: number,
  wanted: (item: T) => boolean,
): T | undefined {
  let best: T | undefined;
  let bestDistance = range * range;
  for (const item of items) {
    const distance = (item.x - from.x) ** 2 + (item.y - from.y) ** 2;
    if (distance < bestDistance && wanted(item)) {
      best = item;
      bestDistance = distance;
    }
  }
  return best;
}

/** Turn towards the target, or meander in slow curves, then swim forward. */
function swim(
  world: World,
  self: { x: number; y: number; heading: number },
  target: { x: number; y: number } | undefined,
  speed: number,
  margin: number,
  phase: number,
  dt: number,
) {
  if (target) {
    const want = Math.atan2(target.y - self.y, target.x - self.x);
    const turn = Math.atan2(Math.sin(want - self.heading), Math.cos(want - self.heading));
    self.heading += turn * Math.min(1, tune.TURN * dt);
  } else {
    self.heading +=
      Math.sin(world.time * tune.MEANDER_RATE + phase * tune.MEANDER_PHASE) * tune.MEANDER * dt;
  }
  const pace = target ? speed : speed * tune.IDLE_PACE;
  self.x += Math.cos(self.heading) * pace * dt;
  self.y += Math.sin(self.heading) * pace * dt;
  const { width, height } = world;
  const x = Math.min(width - margin, Math.max(margin, self.x));
  const y = Math.min(height - margin, Math.max(margin, self.y));
  if (x !== self.x || y !== self.y) self.heading = Math.atan2(height / 2 - y, width / 2 - x);
  self.x = x;
  self.y = y;
}

function pushApart(blobs: Blob[]) {
  const furthest = 2 * (tune.EMPTY_RADIUS + tune.SWELL) + tune.ELBOW_ROOM;
  for (let i = 0; i < blobs.length; i++) {
    const a = blobs[i]!;
    for (let j = i + 1; j < blobs.length; j++) {
      const b = blobs[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      // Most pairs are nowhere near touching, and exact distances are slow.
      if (Math.abs(dx) > furthest || Math.abs(dy) > furthest) continue;
      const gap = radiusOf(a) + radiusOf(b) + tune.ELBOW_ROOM;
      const distance = Math.hypot(dx, dy);
      if (distance >= gap || distance === 0) continue;
      const push = ((gap - distance) / distance) * tune.NUDGE;
      a.x -= dx * push;
      a.y -= dy * push;
      b.x += dx * push;
      b.y += dy * push;
    }
  }
}

/** Straight away from the predator, bending along the walls instead of into them. */
function escape({ width, height }: Size, blob: Blob, { x, y }: Predator) {
  const away = Math.hypot(blob.x - x, blob.y - y) || 1;
  const push = (at: number, size: number) =>
    Math.max(0, 1 - at / tune.WALL) - Math.max(0, 1 - (size - at) / tune.WALL);
  // Any distance would do: only the direction is used.
  const far = 100;
  return {
    x: blob.x + ((blob.x - x) / away + tune.WALL_PUSH * push(blob.x, width)) * far,
    y: blob.y + ((blob.y - y) / away + tune.WALL_PUSH * push(blob.y, height)) * far,
  };
}

function feed(world: World, blob: Blob, dt: number) {
  for (const mouth of blob.mouths) mouth.left = Math.max(0, mouth.left - dt);
  const open = (shape: Shape) =>
    blob.body.sockets.findIndex((s, i) => s === shape && !blob.mouths[i]!.left);
  const speed = speedOf(blob.body);
  blob.energy -= upkeep(blob.body) * dt;
  blob.threat = null;
  blob.poison = null;
  if (blob.body.aware)
    blob.threat =
      nearest(blob, world.predators, tune.AWARE, ({ colors }) =>
        colors.some((color) => blob.body.colors.includes(color)),
      ) ?? null;
  if (blob.threat) {
    blob.energy -= (tune.ALARM_EFFORT + tune.TAIL_EFFORT * blob.body.tails) * dt;
    swim(world, blob, escape(world, blob, blob.threat), speed, tune.BLOB_MARGIN, blob.id, dt);
    return; // Too scared to eat.
  }

  // Only a wary blob can tell poison from food. It leaves poison alone and keeps feeding.
  const { wary } = blob.body;
  if (wary)
    blob.poison =
      nearest(blob, world.food, tune.WARY, (food) => food.poison && eats(blob.body, food)) ?? null;
  if (blob.poison) blob.energy -= tune.BRISTLE_EFFORT * dt;
  const hungry = blob.mouths.some((mouth) => !mouth.left);
  const target = nearest(
    blob,
    hungry ? world.food : [],
    blob.body.aware ? tune.EYE_SIGHT : tune.BLOB_SIGHT,
    (food) => !(wary && food.poison) && open(food.shape) >= 0 && eats(blob.body, food),
  );
  const ahead =
    target && Math.min(tune.AIM_AHEAD, Math.hypot(target.x - blob.x, target.y - blob.y) / speed);
  const aim = target && { x: target.x + target.vx * ahead!, y: target.y + target.vy * ahead! };
  swim(world, blob, aim, speed, tune.BLOB_MARGIN, blob.id, dt);

  if (!target) return;
  // Food that only eyespots can find is swum to for free, or longer sight would starve the tailed.
  if (Math.hypot(target.x - blob.x, target.y - blob.y) < tune.BLOB_SIGHT)
    blob.energy -= tune.TAIL_EFFORT * blob.body.tails * dt;
  if (Math.hypot(target.x - blob.x, target.y - blob.y) > radiusOf(blob) + tune.FOOD_RADIUS) return;
  const { poison } = target;
  blob.mouths[open(target.shape)] = {
    left: poison ? tune.POISON_DIGEST : tune.DIGEST,
    color: target.color,
    poison,
  };
  world.food.splice(world.food.indexOf(target), 1);
  if (poison) {
    blob.energy -= tune.POISON;
  } else {
    blob.energy += tune.MEAL;
  }
  const bite = poison ? "poison" : "meal";
  world.puffs.push({ x: target.x, y: target.y, age: 0, kind: bite });
  world.cues.push(bite);
}

function reproduce(world: World, blob: Blob) {
  if (blob.energy < splitsAt(blob)) return;
  world.puffs.push({ x: blob.x, y: blob.y, age: 0, kind: "birth" });
  // Splitting in two makes both halves a new generation.
  blob.generation++;
  world.cues.push(blob.change ? "evolved" : "split");
  if (blob.change) {
    blob.body = blob.change;
    blob.line = [...blob.line, { body: blob.body, generation: blob.generation }];
    blob.change = null;
    blob.mouths = blob.body.sockets.map(() => ({ left: 0, color: "red", poison: false }));
  }
  blob.energy = birthEnergy(blob.body);
  const angle = world.rng() * Math.PI * 2;
  const twin = addBlob(
    world,
    blob.x + Math.cos(angle) * tune.TWIN_GAP,
    blob.y + Math.sin(angle) * tune.TWIN_GAP,
    blob.body,
  );
  twin.generation = blob.generation;
  twin.line = blob.line;
  world.spawns++;
  const id = kindOf(blob.body);
  world.spawnsBy.set(id, (world.spawnsBy.get(id) ?? 0) + 1);
  // Now, so that one that is gone before the next census still has its row.
  if (!world.species.has(id)) world.species.set(id, blob.body);
}

function hunt(world: World, hunter: Predator, dt: number) {
  hunter.digesting = Math.max(0, hunter.digesting - dt);
  const { x, y } = hunter;
  const { width, height } = world;
  let target: { x: number; y: number } | undefined;
  let prey: Blob | undefined;
  if (world.time >= hunter.until) {
    // Done: straight out past whichever edge is nearest.
    const exits = [
      { away: x, x: -width, y },
      { away: width - x, x: width * 2, y },
      { away: y, x, y: -height },
      { away: height - y, x, y: height * 2 },
    ];
    target = exits.reduce((a, b) => (b.away < a.away ? b : a));
  } else {
    if (!hunter.digesting)
      prey = nearest(
        hunter,
        world.blobs,
        tune.PREDATOR_SIGHT,
        (blob) => blob.energy > 0 && blob.body.colors.some((c) => hunter.colors.includes(c)),
      );
    target =
      prey ??
      (outside(world, hunter, -tune.PREDATOR_RADIUS) ? { x: width / 2, y: height / 2 } : undefined);
  }
  swim(world, hunter, target, tune.PREDATOR_SPEED, -tune.PREDATOR_GONE * 2, hunter.until, dt);
  if (!prey || Math.hypot(prey.x - hunter.x, prey.y - hunter.y) > tune.PREDATOR_RADIUS) return;
  prey.energy = 0;
  world.cues.push("eaten");
  hunter.digesting = tune.PREDATOR_DIGEST;
}

/** ponytail: every blob scans all food, fine for a few hundred of each; add a grid beyond that. */
export function step(world: World, dt: number) {
  const { rng } = world;
  world.time += dt;
  world.cues = [];
  for (const food of world.food) {
    food.x += food.vx * dt;
    food.y += food.vy * dt;
  }
  world.food = world.food.filter((food) => !outside(world, food, tune.FOOD_GONE));
  chance(world);
  const supply = tune.FOOD_PER_SECOND * (world.time < world.famineUntil ? tune.FAMINE_FOOD : 1);
  for (const kind of world.menu)
    // Fast waves bring more in all, but leave less of it on screen at once.
    if (kind.here && rng() < supply * Math.sqrt(kind.pace / tune.ORDINARY_PACE) * dt)
      addFood(world, kind);

  for (const blob of world.blobs) feed(world, blob, dt);
  pushApart(world.blobs);
  for (const hunter of world.predators) hunt(world, hunter, dt);
  world.predators = world.predators.filter(
    (hunter) => world.time < hunter.until || !outside(world, hunter, tune.PREDATOR_GONE),
  );

  const dead = world.blobs.filter((blob) => blob.energy <= 0);
  world.blobs = world.blobs.filter((blob) => blob.energy > 0);
  // A blob that was eaten is heard as that, not as a death as well.
  const starved = dead.length - world.cues.filter((cue) => cue === "eaten").length;
  for (let i = 0; i < starved; i++) world.cues.push("death");
  for (const blob of dead) {
    world.puffs.push({ x: blob.x, y: blob.y, age: 0, kind: "death" });
    if (!blob.change) continue;
    const heir = nearest(
      blob,
      world.blobs,
      Infinity,
      (b) => !b.change && kindOf(b.body) === kindOf(blob.body),
    );
    if (heir) heir.change = blob.change;
  }
  // Newborns join the end of the list, never full, so growing it here is safe.
  for (const blob of world.blobs) reproduce(world, blob);

  const last = world.history.at(-1)!;
  if (last.total && (!world.blobs.length || world.time - last.time >= tune.CENSUS_GAP))
    record(world);

  for (const puff of world.puffs) puff.age += dt;
  world.puffs = world.puffs.filter((puff) => puff.age < tune.PUFF_SECONDS);
}
