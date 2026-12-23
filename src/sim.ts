// Pure ocean rules: no DOM, no canvas. All randomness comes from `world.rng`.
// Units are world units and seconds. The numbers under "Tuning" set the feel.

export const SHAPES = ["triangle", "circle", "square"] as const;
export type Shape = (typeof SHAPES)[number];
export const COLORS = ["red", "blue", "yellow"] as const;
export type Color = (typeof COLORS)[number];
/** Eats anything whose colour is one of `colors` and whose shape is one of `sockets`. */
export type Body = { colors: Color[]; sockets: Shape[] };
export type Rng = () => number;

type Span = readonly [number, number];

export const WIDTH = 2000;
export const HEIGHT = 900;

// Tuning
/** For each kind of food in the ocean. */
const FOOD_PER_SECOND = 2.8;
/**
 * The ocean's own clocks, as [shortest, longest] seconds. They never look at the
 * colony: luck is part of natural selection.
 */
const FIRST_FOOD: Span = [20, 45];
const NEW_FOOD_GAP: Span = [40, 130];
/** How long a food keeps coming, and how long it then stays away. */
const FOOD_STAY: Span = [90, 260];
const FOOD_AWAY: Span = [20, 60];
/** The ocean carries this many foods at once, so losing one matters. */
const MOST_FOODS = 5;
const FIRST_TIDE: Span = [100, 200];
const TIDE_GAP: Span = [50, 160];
const TIDE_STAY: Span = [15, 40];
/** Pieces turn one by one over this long, both ways. */
const TIDE_TURN = 12;
const FIRST_VISIT: Span = [70, 150];
const VISIT_GAP: Span = [25, 110];
const VISIT_STAY: Span = [25, 60];
/** Mostly faster than a blob, or colonies would queue along the edge where food comes in. */
const DRIFT: Span = [35, 60];
/** How far, in radians, a piece can stray from the direction its kind is heading. */
const STRAY: Span = [-0.3, 0.3];
const BLOB_SPEED = 32;
const BLOB_SIGHT = 170;
const DIGEST = 1.5;
const BIRTH_ENERGY = 2;
/** A changed blob keeps more than a newborn, so a new kind has time to find its food. */
const CHANGED_ENERGY = 3;
const POISON = 0.4;
/** Being poisoned shuts a socket for longer than a meal does. */
const POISON_DIGEST = 6;
const PREDATOR_SPEED = 52;
const PREDATOR_SIGHT = 300;
const PREDATOR_DIGEST = 5;
/** Chances of a predator having one, two or three colours are these shares of the list. */
const PREDATOR_COLORS = [1, 1, 1, 2, 2, 3];
const START_BLOBS = 5;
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
  /** Fixed tilt, which also decides how early it turns in a tide. */
  spin: number;
};
/** A food the ocean has had at least once. `here` while more keeps coming, from one side. */
export type Stock = FoodKind & { here: boolean; until: number; heading: number };
/** For a while, everything of one colour or one shape is poison. */
export type Tide = { trait: Color | Shape; from: number; until: number };
export type Blob = {
  id: number;
  x: number;
  y: number;
  heading: number;
  body: Body;
  energy: number;
  /** What each socket is digesting, if anything. */
  mouths: { left: number; color: Color; poison: boolean }[];
  /** The body this blob becomes when it fills up, instead of splitting. */
  change: Body | null;
};
export type Predator = {
  x: number;
  y: number;
  heading: number;
  /** The only colours it eats. */
  colors: Color[];
  digesting: number;
  /** When it stops hunting and heads for the nearest edge. */
  until: number;
};
export type Puff = { x: number; y: number; age: number; kind: "poison" | "death" | "birth" };
export type World = {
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
  /** When the next of each event is due. */
  next: { food: number; tide: number; visit: number };
  puffs: Puff[];
  offers: Map<string, Body[]>;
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
export const kindOf = (body: Body) => `${body.colors.join()}:${body.sockets.join()}`;
const extras = (body: Body) => body.colors.length + body.sockets.length - 2;
/** Being able to eat more things costs more to keep up. */
export const upkeep = (body: Body) => 0.04 + 0.015 * extras(body);
export const fullAt = (body: Body) => 2 * BIRTH_ENERGY + extras(body);
/** Blobs swell as they fill, so hunger is visible. */
export const radiusOf = (blob: Blob) =>
  19 + 9 * Math.max(0, Math.min(1, blob.energy / fullAt(blob.body)));

/**
 * Every body one mutation away, using only colours and shapes seen in the ocean.
 * Extra colours come first: a second socket needs a body with at least two colours.
 */
export function mutations({ colors, sockets }: Body, menu: FoodKind[]): Body[] {
  const seenColors = COLORS.filter((color) => menu.some((food) => food.color === color));
  const seenShapes = SHAPES.filter((shape) => menu.some((food) => food.shape === shape));
  const found = new Map<string, Body>();
  const add = (c: Color[], s: Shape[]) => {
    const next = {
      colors: COLORS.filter((color) => c.includes(color)),
      sockets: SHAPES.filter((shape) => s.includes(shape)),
    };
    if (c.length && s.length) found.set(kindOf(next), next);
  };
  for (const color of seenColors) {
    add([...colors, color], sockets);
    colors.forEach((_, i) => add(colors.with(i, color), sockets));
  }
  for (const shape of seenShapes) {
    if (colors.length > 1) add(colors, [...sockets, shape]);
    sockets.forEach((_, i) => add(colors, sockets.with(i, shape)));
  }
  colors.forEach((_, i) => add(colors.toSpliced(i, 1), sockets));
  sockets.forEach((_, i) => add(colors, sockets.toSpliced(i, 1)));
  found.delete(kindOf({ colors, sockets }));
  return [...found.values()];
}

/** Up to three possible offspring for a kind. They stay put until one is used. */
export function offersFor(world: World, parent: Body): Body[] {
  const key = kindOf(parent);
  let offers = world.offers.get(key);
  if (!offers) {
    const pool = mutations(parent, world.menu);
    offers = [];
    while (offers.length < 3 && pool.length)
      offers.push(pool.splice(Math.floor(world.rng() * pool.length), 1)[0]!);
    world.offers.set(key, offers);
  }
  return offers;
}

/** Ask one blob to change, rather than split, the next time it is full. */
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
  };
  world.blobs.push(blob);
  return blob;
}

/** How far off screen something must be to be out of sight. */
const outside = ({ x, y }: { x: number; y: number }, by: number) =>
  x < -by || y < -by || x > WIDTH + by || y > HEIGHT + by;

/** A point just past the edge, spread so that a drift this way covers the whole ocean evenly. */
function entry(rng: Rng, heading: number, by: number) {
  const dx = Math.cos(heading);
  const dy = Math.sin(heading);
  const sides = Math.abs(dx) * HEIGHT;
  return rng() * (sides + Math.abs(dy) * WIDTH) < sides
    ? { x: dx > 0 ? -by : WIDTH + by, y: rng() * HEIGHT }
    : { x: rng() * WIDTH, y: dy > 0 ? -by : HEIGHT + by };
}

/** Food drifts in past one edge and out past another. It never just appears. */
function addFood(world: World, { color, shape, heading }: Stock) {
  const { rng } = world;
  const way = heading + between(rng, STRAY);
  const speed = between(rng, DRIFT);
  const food: Food = {
    ...entry(rng, way, FOOD_RADIUS * 2),
    vx: Math.cos(way) * speed,
    vy: Math.sin(way) * speed,
    color,
    shape,
    spin: rng() * Math.PI * 2,
  };
  world.food.push(food);
  return food;
}

const has = (kind: FoodKind, trait: Color | Shape) => kind.color === trait || kind.shape === trait;
const between = (rng: Rng, [low, high]: Span) => low + rng() * (high - low);
const pick = <T>(rng: Rng, items: T[]): T | undefined => items[Math.floor(rng() * items.length)];

/** Pieces turn one by one, so a tide can be seen coming. */
export function isPoison({ tide, time }: World, food: Food) {
  if (!tide || !has(food, tide.trait)) return false;
  const lag = (food.spin / (Math.PI * 2)) * TIDE_TURN;
  return time >= tide.from + lag && time < tide.until + lag;
}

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
    food.until = time + between(luck, food.here ? FOOD_STAY : FOOD_AWAY);
    food.heading = luck() * Math.PI * 2;
  }

  if (time >= next.food) {
    next.food = time + between(luck, NEW_FOOD_GAP);
    // Always one step from a food already seen, so a single mutation reaches it.
    // The first newcomer is a new colour.
    const options = COLORS.flatMap((color) => SHAPES.map((shape) => ({ color, shape }))).filter(
      (kind) =>
        !menu.some((f) => f.color === kind.color && f.shape === kind.shape) &&
        menu.some((f) => f.shape === kind.shape || (menu.length > 1 && f.color === kind.color)),
    );
    const kind = menu.filter((f) => f.here).length < MOST_FOODS && pick(luck, options);
    if (kind) {
      menu.push({
        ...kind,
        here: true,
        until: time + between(luck, FOOD_STAY),
        heading: luck() * Math.PI * 2,
      });
      world.menuChanged = time;
      world.offers.clear();
    }
  }

  if (world.tide && time >= world.tide.until + TIDE_TURN) world.tide = null;
  if (time >= next.tide) {
    const here = menu.filter((food) => food.here);
    const traits = [...COLORS, ...SHAPES].filter(
      (trait) => here.some((f) => has(f, trait)) && here.some((f) => !has(f, trait)),
    );
    const trait = pick(luck, traits);
    const until = time + TIDE_TURN + between(luck, TIDE_STAY);
    if (trait) world.tide = { trait, from: time, until };
    next.tide = until + between(luck, TIDE_GAP);
  }

  if (time >= next.visit) {
    next.visit = time + between(luck, VISIT_GAP);
    const heading = luck() * Math.PI * 2;
    const colors = [...COLORS];
    const count = pick(luck, PREDATOR_COLORS)!;
    while (colors.length > count) colors.splice(Math.floor(luck() * colors.length), 1);
    world.predators.push({
      ...entry(luck, heading, PREDATOR_GONE),
      heading,
      colors,
      digesting: 0,
      until: time + between(luck, VISIT_STAY),
    });
  }
}

export function newWorld(rng: Rng): World {
  const luck = seeded(rng() * 2 ** 32);
  const world: World = {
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
        until: between(luck, FOOD_STAY),
        heading: luck() * Math.PI * 2,
      },
    ],
    menuChanged: 0,
    tide: null,
    predators: [],
    next: {
      food: between(luck, FIRST_FOOD),
      tide: between(luck, FIRST_TIDE),
      visit: between(luck, FIRST_VISIT),
    },
    puffs: [],
    offers: new Map(),
  };
  // The game opens on an ocean that has been drifting for a while already.
  for (let i = 0; i < START_FOOD; i++)
    Object.assign(addFood(world, world.menu[0]!), { x: rng() * WIDTH, y: rng() * HEIGHT });
  for (let i = 0; i < START_BLOBS; i++)
    addBlob(world, 380 + i * 60, HEIGHT * 0.4, { colors: ["red"], sockets: ["triangle"] });
  return world;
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

/** Turn towards the target (or wander), then swim forward. */
function swim(
  world: World,
  self: { x: number; y: number; heading: number },
  target: { x: number; y: number } | undefined,
  speed: number,
  margin: number,
  dt: number,
) {
  if (target) {
    const want = Math.atan2(target.y - self.y, target.x - self.x);
    const turn = Math.atan2(Math.sin(want - self.heading), Math.cos(want - self.heading));
    self.heading += turn * Math.min(1, 4 * dt);
  } else {
    self.heading += (world.rng() - 0.5) * 6 * Math.sqrt(dt);
  }
  const pace = target ? speed : speed * 0.5;
  self.x += Math.cos(self.heading) * pace * dt;
  self.y += Math.sin(self.heading) * pace * dt;
  const x = Math.min(WIDTH - margin, Math.max(margin, self.x));
  const y = Math.min(HEIGHT - margin, Math.max(margin, self.y));
  if (x !== self.x || y !== self.y) self.heading = Math.atan2(HEIGHT / 2 - y, WIDTH / 2 - x);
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

function feed(world: World, blob: Blob, dt: number) {
  for (const mouth of blob.mouths) mouth.left = Math.max(0, mouth.left - dt);
  const open = (shape: Shape) =>
    blob.body.sockets.findIndex((s, i) => s === shape && !blob.mouths[i]!.left);
  // Blobs can't tell poison from food. You can.
  const hungry = blob.mouths.some((mouth) => !mouth.left);
  const target = nearest(
    blob,
    hungry ? world.food : [],
    BLOB_SIGHT,
    (food) => open(food.shape) >= 0 && eats(blob.body, food),
  );
  swim(world, blob, target, BLOB_SPEED, 30, dt);
  blob.energy -= upkeep(blob.body) * dt;

  if (!target) return;
  if (Math.hypot(target.x - blob.x, target.y - blob.y) > radiusOf(blob) + FOOD_RADIUS) return;
  const poison = isPoison(world, target);
  blob.mouths[open(target.shape)] = {
    left: poison ? POISON_DIGEST : DIGEST,
    color: target.color,
    poison,
  };
  world.food.splice(world.food.indexOf(target), 1);
  if (poison) {
    blob.energy -= POISON;
    world.puffs.push({ x: blob.x, y: blob.y, age: 0, kind: "poison" });
  } else {
    blob.energy += 1;
  }
}

function reproduce(world: World, blob: Blob) {
  if (blob.energy < fullAt(blob.body)) return;
  world.puffs.push({ x: blob.x, y: blob.y, age: 0, kind: "birth" });
  blob.energy = BIRTH_ENERGY;
  if (blob.change) {
    blob.body = blob.change;
    blob.change = null;
    blob.energy = CHANGED_ENERGY;
    blob.mouths = blob.body.sockets.map(() => ({ left: 0, color: "red", poison: false }));
    return;
  }
  const angle = world.rng() * Math.PI * 2;
  addBlob(world, blob.x + Math.cos(angle) * 24, blob.y + Math.sin(angle) * 24, blob.body);
}

function hunt(world: World, hunter: Predator, dt: number) {
  hunter.digesting = Math.max(0, hunter.digesting - dt);
  const { x, y } = hunter;
  let target: { x: number; y: number } | undefined;
  let prey: Blob | undefined;
  if (world.time >= hunter.until) {
    // Done: straight out past whichever edge is nearest.
    const exits = [
      { away: x, x: -WIDTH, y },
      { away: WIDTH - x, x: WIDTH * 2, y },
      { away: y, x, y: -HEIGHT },
      { away: HEIGHT - y, x, y: HEIGHT * 2 },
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
      prey ?? (outside(hunter, -PREDATOR_RADIUS) ? { x: WIDTH / 2, y: HEIGHT / 2 } : undefined);
  }
  swim(world, hunter, target, PREDATOR_SPEED, -PREDATOR_GONE * 2, dt);
  if (!prey || Math.hypot(prey.x - hunter.x, prey.y - hunter.y) > PREDATOR_RADIUS) return;
  prey.energy = 0;
  hunter.digesting = PREDATOR_DIGEST;
}

/** ponytail: every blob scans all food, fine for a few hundred of each; add a grid beyond that. */
export function step(world: World, dt: number) {
  const { rng } = world;
  world.time += dt;
  for (const food of world.food) {
    food.x += food.vx * dt;
    food.y += food.vy * dt;
  }
  world.food = world.food.filter((food) => !outside(food, FOOD_RADIUS * 2.5));
  chance(world);
  for (const kind of world.menu)
    if (kind.here && rng() < FOOD_PER_SECOND * dt) addFood(world, kind);

  for (const blob of world.blobs) feed(world, blob, dt);
  pushApart(world.blobs);
  for (const hunter of world.predators) hunt(world, hunter, dt);
  world.predators = world.predators.filter(
    (hunter) => world.time < hunter.until || !outside(hunter, PREDATOR_GONE),
  );

  const dead = world.blobs.filter((blob) => blob.energy <= 0);
  world.blobs = world.blobs.filter((blob) => blob.energy > 0);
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

  for (const puff of world.puffs) puff.age += dt;
  world.puffs = world.puffs.filter((puff) => puff.age < PUFF_SECONDS);
}
