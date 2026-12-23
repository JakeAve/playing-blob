// Pure ocean rules: no DOM, no canvas. All randomness comes from `world.rng`.
// Units are world units and seconds. The numbers under "Tuning" set the feel.

export const SHAPES = ["triangle", "circle", "square"] as const;
export type Shape = (typeof SHAPES)[number];
export const COLORS = ["red", "blue", "yellow"] as const;
export type Color = (typeof COLORS)[number];
/** Eats anything whose colour is one of `colors` and whose shape is one of `sockets`. */
export type Body = { colors: Color[]; sockets: Shape[] };
export type Rng = () => number;

export const WIDTH = 2000;
export const HEIGHT = 900;

// Tuning
/** For each kind of food in the ocean. */
const FOOD_PER_SECOND = 2.2;
/** A new food drifts in once the newest one is this far eaten down... */
const SCARCE = 0.5;
/** ...and has had at least this long to be noticed. */
const FOOD_GAP = 40;
/** Poison copies a food once this many blobs live on it, and thickens as more do. */
const POISON_FROM = 6;
const POISON_GROWTH = 0.02;
const MAX_POISON = 0.4;
const CURRENT = 10;
export const FOOD_LIFE = 40;
const BLOB_SPEED = 32;
const BLOB_SIGHT = 170;
const DIGEST = 1.5;
const BIRTH_ENERGY = 2;
/** A changed blob keeps more than a newborn, so a new kind has time to find its food. */
const CHANGED_ENERGY = 3;
const POISON = 1;
const PREDATOR_SPEED = 52;
const PREDATOR_SIGHT = 300;
const PREDATOR_DIGEST = 2.5;
const PREDATOR_ENERGY = 6;
const PREDATOR_UPKEEP = 0.22;
/** Below this energy a predator stops being picky about colour. */
const PREDATOR_HUNGRY = 3;
/** One predator comes for every this many blobs of a colour. */
const PREY_PER_PREDATOR = 20;
const PREDATOR_ARRIVAL = 0.05;
const START_BLOBS = 5;

export const FOOD_RADIUS = 9;
export const PREDATOR_RADIUS = 46;
export const PUFF_SECONDS = 0.7;

export type FoodKind = { color: Color; shape: Shape };
export type Food = FoodKind & {
  x: number;
  y: number;
  spin: number;
  age: number;
  poison: boolean;
};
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
  /** The colour it goes for first. */
  color: Color;
  energy: number;
  digesting: number;
};
export type Puff = { x: number; y: number; age: number; kind: "poison" | "death" | "birth" };
export type World = {
  rng: Rng;
  time: number;
  nextId: number;
  blobs: Blob[];
  food: Food[];
  /** Every food in the ocean so far, newest last. */
  menu: FoodKind[];
  menuChanged: number;
  predators: Predator[];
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

/** Food wells up anywhere, so nobody has to queue at the edge of an open ocean. */
function addFood(world: World, { color, shape }: FoodKind, poison: boolean, age = 0) {
  const { rng } = world;
  const x = rng() * WIDTH;
  const y = rng() * HEIGHT;
  world.food.push({ x, y, color, shape, poison, age, spin: rng() * Math.PI * 2 });
}

/**
 * Bring in a food that differs from one already here by one thing, so there is
 * always a single mutation that reaches it. The first newcomer is a new colour.
 */
function introduceFood(world: World) {
  const { menu, rng } = world;
  const has = (kind: FoodKind) =>
    menu.some((food) => food.color === kind.color && food.shape === kind.shape);
  const next = COLORS.flatMap((color) => SHAPES.map((shape) => ({ color, shape }))).filter(
    (kind) =>
      !has(kind) &&
      menu.some(
        (food) => food.shape === kind.shape || (menu.length > 1 && food.color === kind.color),
      ),
  );
  if (!next.length) return;
  menu.push(next[Math.floor(rng() * next.length)]!);
  world.menuChanged = world.time;
  world.offers.clear();
}

function growFood(world: World, dt: number) {
  const { rng, menu } = world;
  for (const kind of menu) {
    if (rng() < FOOD_PER_SECOND * dt) addFood(world, kind, false);
    const eaters = world.blobs.filter((blob) => eats(blob.body, kind)).length;
    const poison = Math.min(MAX_POISON, Math.max(0, eaters - POISON_FROM) * POISON_GROWTH);
    if (rng() < FOOD_PER_SECOND * poison * dt) addFood(world, kind, true);
  }
  const newest = menu.at(-1)!;
  const left = world.food.filter(
    (food) => !food.poison && food.color === newest.color && food.shape === newest.shape,
  ).length;
  if (
    world.time - world.menuChanged > FOOD_GAP &&
    left < FOOD_PER_SECOND * FOOD_LIFE * SCARCE &&
    world.blobs.length
  )
    introduceFood(world);
}

export function newWorld(rng: Rng): World {
  const world: World = {
    rng,
    time: 0,
    nextId: 1,
    blobs: [],
    food: [],
    menu: [{ color: "red", shape: "triangle" }],
    menuChanged: 0,
    predators: [],
    puffs: [],
    offers: new Map(),
  };
  for (let i = 0; i < FOOD_PER_SECOND * FOOD_LIFE; i++)
    addFood(world, world.menu[0]!, false, rng() * FOOD_LIFE);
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
  const target = nearest(
    blob,
    world.food,
    BLOB_SIGHT,
    (food) => open(food.shape) >= 0 && eats(blob.body, food),
  );
  swim(world, blob, target, BLOB_SPEED, 30, dt);
  blob.energy -= upkeep(blob.body) * dt;

  if (!target) return;
  if (Math.hypot(target.x - blob.x, target.y - blob.y) > radiusOf(blob) + FOOD_RADIUS) return;
  blob.mouths[open(target.shape)] = { left: DIGEST, color: target.color, poison: target.poison };
  world.food.splice(world.food.indexOf(target), 1);
  if (target.poison) {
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
  hunter.energy -= PREDATOR_UPKEEP * dt;
  hunter.digesting = Math.max(0, hunter.digesting - dt);
  const alive = (blob: Blob) => blob.energy > 0;
  const favourite = (blob: Blob) => alive(blob) && blob.body.colors.includes(hunter.color);
  let prey: Blob | undefined;
  if (!hunter.digesting) {
    prey = nearest(hunter, world.blobs, PREDATOR_SIGHT, favourite);
    if (!prey && hunter.energy < PREDATOR_HUNGRY)
      prey = nearest(hunter, world.blobs, PREDATOR_SIGHT, alive);
  }
  swim(world, hunter, prey, PREDATOR_SPEED, PREDATOR_RADIUS, dt);
  if (!prey || Math.hypot(prey.x - hunter.x, prey.y - hunter.y) > PREDATOR_RADIUS) return;
  prey.energy = 0;
  hunter.digesting = PREDATOR_DIGEST;
  hunter.energy = Math.min(
    PREDATOR_ENERGY,
    hunter.energy + (prey.body.colors.includes(hunter.color) ? 1 : 0.5),
  );
}

/** ponytail: every blob scans all food, fine for a few hundred of each; add a grid beyond that. */
export function step(world: World, dt: number) {
  const { rng } = world;
  world.time += dt;
  for (const food of world.food) {
    food.y += CURRENT * dt;
    food.age += dt;
  }
  world.food = world.food.filter((food) => food.age < FOOD_LIFE && food.y < HEIGHT + FOOD_RADIUS);
  growFood(world, dt);

  for (const blob of world.blobs) feed(world, blob, dt);
  pushApart(world.blobs);
  for (const hunter of world.predators) hunt(world, hunter, dt);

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

  world.predators = world.predators.filter((hunter) => {
    if (hunter.energy > 0) return true;
    world.puffs.push({ x: hunter.x, y: hunter.y, age: 0, kind: "death" });
    return false;
  });
  for (const color of COLORS) {
    const prey = world.blobs.filter((blob) => blob.body.colors.includes(color));
    const hunters = world.predators.filter((hunter) => hunter.color === color).length;
    const room = Math.floor(prey.length / PREY_PER_PREDATOR) - hunters;
    if (room <= 0 || rng() >= PREDATOR_ARRIVAL * dt) continue;
    world.predators.push({
      // Arrives from below, somewhere under its prey.
      x: prey[Math.floor(rng() * prey.length)]!.x,
      y: HEIGHT - PREDATOR_RADIUS,
      heading: -Math.PI / 2,
      color,
      energy: PREDATOR_ENERGY,
      digesting: 0,
    });
  }

  for (const puff of world.puffs) puff.age += dt;
  world.puffs = world.puffs.filter((puff) => puff.age < PUFF_SECONDS);
}
