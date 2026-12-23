// Pure ocean rules: no DOM, no canvas. All randomness comes from `world.rng`.
// Units are world units and seconds. The numbers under "Tuning" set the feel.

export const SHAPES = ["triangle", "circle", "square"] as const;
export type Shape = (typeof SHAPES)[number];
export const COLORS = ["red", "blue", "yellow"] as const;
export type Color = (typeof COLORS)[number];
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
};
export type Rng = () => number;

type Span = readonly [number, number];

/** Every ocean is as big as this one, but shaped like the window it's in. */
export const WIDTH = 2000;
export const HEIGHT = 900;
export type Size = { width: number; height: number };

/** An ocean the shape of a window, always stored long side across, however a phone is held. */
export function sizeFor(across: number, down: number): Size {
  const ratio = Math.max(across, down) / Math.min(across, down);
  const height = Math.sqrt((WIDTH * HEIGHT) / ratio);
  return { width: height * ratio, height };
}

// Tuning
/** For each kind of food in the ocean, in a wave of ordinary pace. */
const FOOD_PER_SECOND = 2.8;
/**
 * The ocean's own clocks, as [shortest, longest] seconds. They never look at the
 * colony: luck is part of natural selection.
 */
const FIRST_FOOD: Span = [20, 35];
const NEW_FOOD_GAP: Span = [40, 130];
/** How long a food keeps coming, and how long it then stays away. */
const FOOD_STAY: Span = [90, 260];
const FOOD_AWAY: Span = [20, 60];
/** The ocean carries this many foods at once, so losing one matters. */
const MOST_FOODS = 5;
const TIDE_GAP: Span = [50, 160];
const TIDE_STAY: Span = [15, 40];
const VISIT_GAP: Span = [25, 110];
const VISIT_STAY: Span = [25, 60];
/** Now and then all food thins out at once, to this share of the usual. */
const FAMINE_FOOD = 0.15;
const FAMINE_GAP: Span = [110, 260];
const FAMINE_STAY: Span = [25, 55];
/** And now and then a pack comes in together, all after the same one or two colors. */
const SWARM_SIZE = [4, 5, 6, 7];
const SWARM_GAP: Span = [110, 260];
const SWARM_STAY: Span = [18, 32];
/**
 * The opening brings in one new thing at a time: a shape, poison, a color, then a lone
 * predator. Each sets the clock for the one after it, so the order never changes. The
 * predator starts every other clock.
 */
const SHAPE_TO_TIDE: Span = [30, 45];
const FIRST_TIDE_STAY: Span = [15, 20];
const TIDE_TO_COLOR: Span = [15, 30];
const COLOR_TO_VISIT: Span = [45, 70];
const FIRST_VISIT_STAY: Span = [20, 30];
/** After that first predator: how soon each food stops, and the first famine and swarm come. */
const VISIT_TO_FOOD_STOP: Span = [10, 150];
const VISIT_TO_FAMINE: Span = [40, 150];
const VISIT_TO_SWARM: Span = [60, 190];
/** How fast a wave of food crosses the ocean. Each wave has its own pace. */
const PACE: Span = [20, 95];
/** Until tails are on offer, so a fast wave can't starve a colony with no answer to it. */
const EARLY_PACE: Span = [35, 60];
const ORDINARY_PACE = 47;
/** Pieces of one wave don't keep perfect step. */
const RAGGED: Span = [0.85, 1.15];
/** How far, in radians, a piece can stray from the direction its kind is heading. */
const STRAY: Span = [-0.3, 0.3];
const BLOB_SPEED = 32;
/** Each tail adds this much of the plain speed: two outswim a predator, one doesn't quite. */
const TAIL = 0.45;
const MAX_TAILS = 2;
/** Parts burn energy every second, on top of a plain blob's 0.04: a little at rest... */
const PART_UPKEEP = 0.002;
/** ...more for each tail while fleeing, or chasing food within normal sight... */
const TAIL_EFFORT = 0.025;
/** ...and more for awareness while it is rippling at a predator. */
const ALARM_EFFORT = 0.04;
/** ...and more for cilia while they bristle at poison. */
const BRISTLE_EFFORT = 0.01;
/** How close a predator gets before an aware blob notices. */
const AWARE = 230;
/** How close poison gets before a wary blob bristles. */
export const WARY = 110;
const BLOB_SIGHT = 170;
/** How far off an aware blob finds food. */
const EYE_SIGHT = 280;
const DIGEST = 1.5;
const BIRTH_ENERGY = 2;
const POISON = 0.4;
/** Being poisoned shuts a socket for longer than a meal does. */
const POISON_DIGEST = 6;
const PREDATOR_SPEED = 52;
const PREDATOR_SIGHT = 300;
const PREDATOR_DIGEST = 3.5;
/** Chances of a predator having one, two or three colors are these shares of the list. */
const PREDATOR_COLORS = [1, 1, 1, 2, 2, 3];
const START_BLOBS = 5;
/** Seconds between population counts. A species that comes and goes in between is missed. */
const CENSUS_GAP = 1;
const START_FOOD = 85;

export const FOOD_RADIUS = 9;
export const PREDATOR_RADIUS = 46;
/** Clear of the edge, tail and all. */
const PREDATOR_GONE = PREDATOR_RADIUS * 2;
export const PUFF_SECONDS = 0.7;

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
export type Blob = {
  id: number;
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
export type Census = { time: number; total: number; counts: Map<string, number> };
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
  offers: Map<string, Body[]>;
  /** Every species so far by id, in order of first appearance. */
  species: Map<string, Body>;
  /** One census a second, ending with the one that finds nobody. */
  history: Census[];
};

/** Seedable RNG (mulberry32). */
export function seeded(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const eats = ({ colors, sockets }: Body, { color, shape }: FoodKind) =>
  colors.includes(color) && sockets.includes(shape);
/** A species id spelled out from its traits, like RB-T-2AW, so the same traits always share one. */
export const kindOf = ({ colors, sockets, tails, aware, wary }: Body) => {
  const initials = (traits: string[]) => traits.map((trait) => trait[0]!.toUpperCase()).join("");
  const extra = `${tails || ""}${aware ? "A" : ""}${wary ? "W" : ""}`;
  return `${initials(colors)}-${initials(sockets)}${extra && `-${extra}`}`;
};
const extras = (body: Body) => body.colors.length + body.sockets.length - 2;
const parts = (body: Body) => body.tails + Number(body.aware) + Number(body.wary);
export const speedOf = (body: Body) => BLOB_SPEED * (1 + TAIL * body.tails);
/** Every extra part costs more to keep up. */
export const upkeep = (body: Body) => 0.04 + 0.015 * extras(body) + PART_UPKEEP * parts(body);
export const fullAt = (body: Body) => 2 * BIRTH_ENERGY + extras(body);
/** Blobs swell as they fill, so hunger is visible. */
export const radiusOf = (blob: Blob) =>
  19 + 9 * Math.max(0, Math.min(1, blob.energy / fullAt(blob.body)));

/**
 * Every body one mutation away, using only what has been seen in the ocean: colors and
 * shapes from food, tails and awareness from predators, cilia from poison.
 * Extra colors come first: a second socket needs a body with at least two colors.
 */
export function mutations(
  body: Body,
  menu: FoodKind[],
  { metPredator, metPoison }: Pick<World, "metPredator" | "metPoison">,
): Body[] {
  const { colors, sockets, tails, aware, wary } = body;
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
    if (tails < MAX_TAILS) add({ tails: tails + 1 });
  }
  if (tails) add({ tails: tails - 1 });
  if (metPoison) add({ wary: !wary });
  found.delete(kindOf(body));
  return [...found.values()];
}

/**
 * Up to three changes of diet and one of body parts, so neither crowds out the other.
 * They stay put until one is used.
 */
export function offersFor(world: World, parent: Body): Body[] {
  const key = kindOf(parent);
  let offers = world.offers.get(key);
  if (!offers) {
    const pool = mutations(parent, world.menu, world);
    const draw = (from: Body[], count: number) =>
      Array.from({ length: Math.min(count, from.length) }, () =>
        from.splice(Math.floor(world.rng() * from.length), 1),
      ).flat();
    const samePart = (next: Body) => parts(next) === parts(parent);
    offers = [
      ...draw(pool.filter(samePart), 3),
      ...draw(
        pool.filter((next) => !samePart(next)),
        1,
      ),
    ];
    world.offers.set(key, offers);
  }
  return offers;
}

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
    x,
    y,
    heading: world.rng() * Math.PI * 2,
    body: form,
    energy: BIRTH_ENERGY,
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
  const way = heading + between(rng, STRAY);
  const speed = pace * between(rng, RAGGED);
  const food: Food = {
    ...entry(world, rng, way, FOOD_RADIUS * 2),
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

/** How long a wave of food lasts, which way it drifts and how fast. None stops during the opening. */
const wave = ({ luck, time, metPredator }: Pick<World, "luck" | "time" | "metPredator">) => ({
  until: metPredator ? time + between(luck, FOOD_STAY) : Infinity,
  heading: luck() * Math.PI * 2,
  pace: between(luck, metPredator ? PACE : EARLY_PACE),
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
      : others.length < MOST_FOODS;
    if (food.here) Object.assign(food, wave(world));
    else food.until = time + between(luck, FOOD_AWAY);
  }

  if (time >= next.food) {
    next.food = time + between(luck, NEW_FOOD_GAP);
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
    const kind = menu.filter((f) => f.here).length < MOST_FOODS && pick(luck, options);
    if (kind) {
      menu.push({ ...kind, here: true, ...wave(world) });
      world.menuChanged = time;
      if (menu.length === 2) {
        next.food = Infinity;
        next.tide = time + between(luck, SHAPE_TO_TIDE);
      } else if (menu.length === 3) next.visit = time + between(luck, COLOR_TO_VISIT);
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
    const until = time + between(luck, world.metPoison ? TIDE_STAY : FIRST_TIDE_STAY);
    next.tide = until + between(luck, TIDE_GAP);
    if (trait) {
      world.tide = { trait, until };
      if (!world.metPoison) {
        world.metPoison = true;
        world.offers.clear();
        next.food = until + between(luck, TIDE_TO_COLOR);
        next.tide = Infinity;
      }
    }
  }

  if (time >= next.famine) {
    world.famineUntil = time + between(luck, FAMINE_STAY);
    next.famine = world.famineUntil + between(luck, FAMINE_GAP);
  }

  if (time >= next.visit) {
    next.visit = time + between(luck, VISIT_GAP);
    if (world.metPredator) sendPredators(world, 1, pick(luck, PREDATOR_COLORS)!, VISIT_STAY);
    else {
      world.metPredator = true;
      world.offers.clear();
      // A gentle one: a short stay, and one color that is already about.
      const seen = COLORS.filter((color) => menu.some((food) => food.color === color));
      sendPredators(world, 1, 1, FIRST_VISIT_STAY, seen);
      // The opening is over. From here on, everything runs on its own clock.
      for (const food of menu) food.until = time + between(luck, VISIT_TO_FOOD_STOP);
      next.tide = time + between(luck, TIDE_GAP);
      next.famine = time + between(luck, VISIT_TO_FAMINE);
      next.swarm = time + between(luck, VISIT_TO_SWARM);
    }
  }
  if (time >= next.swarm) {
    next.swarm = time + between(luck, SWARM_GAP);
    // Never all three colors, so there is always a way to be safe from a swarm.
    sendPredators(world, pick(luck, SWARM_SIZE)!, pick(luck, [1, 1, 2])!, SWARM_STAY);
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
      ...entry(world, luck, heading, PREDATOR_GONE),
      heading,
      colors,
      digesting: 0,
      until,
    });
}

export function newWorld(
  rng: Rng,
  { width, height }: Size = { width: WIDTH, height: HEIGHT },
): World {
  const luck = seeded(rng() * 2 ** 32);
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
      food: between(luck, FIRST_FOOD),
      tide: Infinity,
      visit: Infinity,
      famine: Infinity,
      swarm: Infinity,
    },
    famineUntil: 0,
    puffs: [],
    cues: [],
    offers: new Map(),
    species: new Map(),
    history: [],
  };
  // The game opens on an ocean that has been drifting for a while already.
  for (let i = 0; i < START_FOOD; i++)
    Object.assign(addFood(world, world.menu[0]!), { x: rng() * width, y: rng() * height });
  for (let i = 0; i < START_BLOBS; i++)
    addBlob(world, 380 + i * 60, height * 0.4, {
      colors: ["red"],
      sockets: ["triangle"],
      tails: 0,
      aware: false,
      wary: false,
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

function record({ time, blobs, species, history }: World) {
  const counts = new Map<string, number>();
  for (const { body } of blobs) {
    const id = kindOf(body);
    if (!species.has(id)) species.set(id, body);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  history.push({ time, total: blobs.length, counts });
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
    self.heading += turn * Math.min(1, 4 * dt);
  } else {
    self.heading += Math.sin(world.time * 0.7 + phase * 2.4) * 0.8 * dt;
  }
  const pace = target ? speed : speed * 0.5;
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
  for (let i = 0; i < blobs.length; i++) {
    const a = blobs[i]!;
    for (let j = i + 1; j < blobs.length; j++) {
      const b = blobs[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      // Most pairs are nowhere near touching, and exact distances are slow.
      if (Math.abs(dx) > 60 || Math.abs(dy) > 60) continue;
      const gap = radiusOf(a) + radiusOf(b) + 4;
      const distance = Math.hypot(dx, dy);
      if (distance >= gap || distance === 0) continue;
      const push = ((gap - distance) / distance) * 0.08;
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
    Math.max(0, 1 - at / 120) - Math.max(0, 1 - (size - at) / 120);
  return {
    x: blob.x + ((blob.x - x) / away + 1.5 * push(blob.x, width)) * 100,
    y: blob.y + ((blob.y - y) / away + 1.5 * push(blob.y, height)) * 100,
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
      nearest(blob, world.predators, AWARE, ({ colors }) =>
        colors.some((color) => blob.body.colors.includes(color)),
      ) ?? null;
  if (blob.threat) {
    blob.energy -= (ALARM_EFFORT + TAIL_EFFORT * blob.body.tails) * dt;
    swim(world, blob, escape(world, blob, blob.threat), speed, 30, blob.id, dt);
    return; // Too scared to eat.
  }

  // Only a wary blob can tell poison from food. It leaves poison alone and keeps feeding.
  const { wary } = blob.body;
  if (wary)
    blob.poison =
      nearest(blob, world.food, WARY, (food) => food.poison && eats(blob.body, food)) ?? null;
  if (blob.poison) blob.energy -= BRISTLE_EFFORT * dt;
  const hungry = blob.mouths.some((mouth) => !mouth.left);
  const target = nearest(
    blob,
    hungry ? world.food : [],
    blob.body.aware ? EYE_SIGHT : BLOB_SIGHT,
    (food) => !(wary && food.poison) && open(food.shape) >= 0 && eats(blob.body, food),
  );
  // Aims slightly ahead of moving food. Any further ahead and colonies hold station at the edge.
  const ahead = target && Math.min(0.6, Math.hypot(target.x - blob.x, target.y - blob.y) / speed);
  const aim = target && { x: target.x + target.vx * ahead!, y: target.y + target.vy * ahead! };
  swim(world, blob, aim, speed, 30, blob.id, dt);

  if (!target) return;
  // Food that only eyespots can find is swum to for free, or longer sight would starve the tailed.
  if (Math.hypot(target.x - blob.x, target.y - blob.y) < BLOB_SIGHT)
    blob.energy -= TAIL_EFFORT * blob.body.tails * dt;
  if (Math.hypot(target.x - blob.x, target.y - blob.y) > radiusOf(blob) + FOOD_RADIUS) return;
  const { poison } = target;
  blob.mouths[open(target.shape)] = {
    left: poison ? POISON_DIGEST : DIGEST,
    color: target.color,
    poison,
  };
  world.food.splice(world.food.indexOf(target), 1);
  if (poison) {
    blob.energy -= POISON;
  } else {
    blob.energy += 1;
  }
  const bite = poison ? "poison" : "meal";
  world.puffs.push({ x: target.x, y: target.y, age: 0, kind: bite });
  world.cues.push(bite);
}

function reproduce(world: World, blob: Blob) {
  if (blob.energy < fullAt(blob.body)) return;
  world.puffs.push({ x: blob.x, y: blob.y, age: 0, kind: "birth" });
  blob.energy = BIRTH_ENERGY;
  world.cues.push(blob.change ? "evolved" : "split");
  if (blob.change) {
    blob.body = blob.change;
    blob.change = null;
    blob.mouths = blob.body.sockets.map(() => ({ left: 0, color: "red", poison: false }));
  }
  const angle = world.rng() * Math.PI * 2;
  addBlob(world, blob.x + Math.cos(angle) * 24, blob.y + Math.sin(angle) * 24, blob.body);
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
        PREDATOR_SIGHT,
        (blob) => blob.energy > 0 && blob.body.colors.some((c) => hunter.colors.includes(c)),
      );
    target =
      prey ??
      (outside(world, hunter, -PREDATOR_RADIUS) ? { x: width / 2, y: height / 2 } : undefined);
  }
  swim(world, hunter, target, PREDATOR_SPEED, -PREDATOR_GONE * 2, hunter.until, dt);
  if (!prey || Math.hypot(prey.x - hunter.x, prey.y - hunter.y) > PREDATOR_RADIUS) return;
  prey.energy = 0;
  world.cues.push("eaten");
  hunter.digesting = PREDATOR_DIGEST;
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
  world.food = world.food.filter((food) => !outside(world, food, FOOD_RADIUS * 2.5));
  chance(world);
  const supply = FOOD_PER_SECOND * (world.time < world.famineUntil ? FAMINE_FOOD : 1);
  for (const kind of world.menu)
    // Fast waves bring more in all, but leave less of it on screen at once.
    if (kind.here && rng() < supply * Math.sqrt(kind.pace / ORDINARY_PACE) * dt)
      addFood(world, kind);

  for (const blob of world.blobs) feed(world, blob, dt);
  pushApart(world.blobs);
  for (const hunter of world.predators) hunt(world, hunter, dt);
  world.predators = world.predators.filter(
    (hunter) => world.time < hunter.until || !outside(world, hunter, PREDATOR_GONE),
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
  if (last.total && (!world.blobs.length || world.time - last.time >= CENSUS_GAP)) record(world);

  for (const puff of world.puffs) puff.age += dt;
  world.puffs = world.puffs.filter((puff) => puff.age < PUFF_SECONDS);
}
