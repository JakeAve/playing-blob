// Pure ocean rules: no DOM, no canvas. All randomness comes from `world.rng`.
// Units are world units and seconds. The numbers under "Tuning" set the feel.

export const SHAPES = ["circle", "triangle", "square"] as const;
export type Shape = (typeof SHAPES)[number];
/** Order matters: each colour is poisoned by the one after it. */
export const COLORS = ["red", "yellow", "blue"] as const;
export type Color = (typeof COLORS)[number];
export type Body = { color: Color; sockets: Shape[] };
export type Rng = () => number;

export const WIDTH = 2000;
export const HEIGHT = 900;
/** Food fades from the shallows mix to the reef mix between these. */
export const BORDER = [800, 1200] as const;

// Tuning
const FOOD_PER_SECOND = 11;
const CURRENT = 10;
export const FOOD_LIFE = 40;
const BLOB_SPEED = 32;
const BLOB_SIGHT = 170;
const DIGEST = 1.5;
const BIRTH_ENERGY = 2;
/** A changed blob keeps more than a newborn, so a new kind has time to find its food. */
const CHANGED_ENERGY = 3;
const POISON = 1;
const PREDATOR_SPEED = 40;
const PREDATOR_SIGHT = 240;
const PREDATOR_DIGEST = 5;
const PREDATOR_ENERGY = 5;
const PREDATOR_UPKEEP = 0.2;
const PREDATOR_POISON = 3;
/** Below this many matching blobs, no predator bothers to come. */
const PREY_PER_PREDATOR = 25;
const PREDATOR_ARRIVAL = 0.05;
const START_BLOBS = 3;
const MAX_SOCKETS = 4;

export const FOOD_RADIUS = 9;
export const PREDATOR_RADIUS = 46;
export const PUFF_SECONDS = 0.7;

type Mix = [weight: number, color: Color, shape: Shape][];
// Each place holds a main food, a second one a colony must evolve towards, and
// enough of the in-between foods to survive the journey.
const SHALLOWS: Mix = [
  [40, "red", "triangle"],
  [6, "yellow", "triangle"],
  [12, "red", "square"],
  [32, "blue", "square"],
];
const REEF: Mix = [
  [38, "red", "circle"],
  [10, "yellow", "circle"],
  [32, "yellow", "square"],
  [6, "blue", "circle"],
];

export type Food = { x: number; y: number; color: Color; shape: Shape; spin: number; age: number };
export type Blob = {
  id: number;
  x: number;
  y: number;
  heading: number;
  body: Body;
  energy: number;
  /** What each socket is digesting, if anything. */
  mouths: { left: number; color: Color }[];
  /** The body this blob becomes when it fills up, instead of splitting. */
  change: Body | null;
};
export type Predator = {
  x: number;
  y: number;
  heading: number;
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

/** The one colour rule, shared by blobs eating food and predators eating blobs. */
export function effect(eater: Color, eaten: Color): "food" | "poison" | "nothing" {
  const steps = (COLORS.indexOf(eaten) - COLORS.indexOf(eater) + 3) % 3;
  return (["food", "poison", "nothing"] as const)[steps]!;
}

export const kindOf = (body: Body) => `${body.color}:${body.sockets.join()}`;
export const upkeep = (body: Body) => 0.02 + 0.02 * body.sockets.length;
export const fullAt = (body: Body) => 2 * BIRTH_ENERGY + body.sockets.length - 1;
/** Blobs swell as they fill, so hunger is visible. */
export const radiusOf = (blob: Blob) =>
  19 + 9 * Math.max(0, Math.min(1, blob.energy / fullAt(blob.body)));

const body = (color: Color, sockets: Shape[]): Body => ({
  color,
  sockets: sockets.toSorted((a, b) => SHAPES.indexOf(a) - SHAPES.indexOf(b)),
});

/** Every body one mutation away. */
export function mutations({ color, sockets }: Body): Body[] {
  const found = new Map<string, Body>();
  const add = (next: Body) => found.set(kindOf(next), next);
  for (const other of COLORS) add(body(other, sockets));
  for (const shape of SHAPES) {
    if (sockets.length < MAX_SOCKETS) add(body(color, [...sockets, shape]));
    sockets.forEach((_, i) => add(body(color, sockets.with(i, shape))));
  }
  if (sockets.length > 1) sockets.forEach((_, i) => add(body(color, sockets.toSpliced(i, 1))));
  found.delete(kindOf({ color, sockets }));
  return [...found.values()];
}

/** Three possible offspring for a kind. They stay put until one is used. */
export function offersFor(world: World, parent: Body): Body[] {
  const key = kindOf(parent);
  let offers = world.offers.get(key);
  if (!offers) {
    const pool = mutations(parent);
    offers = Array.from(
      { length: 3 },
      () => pool.splice(Math.floor(world.rng() * pool.length), 1)[0]!,
    );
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
    mouths: form.sockets.map(() => ({ left: 0, color: "red" })),
    change: null,
  };
  world.blobs.push(blob);
  return blob;
}

/** Food wells up anywhere, so nobody has to queue at the edge of an open ocean. */
function addFood(world: World, age: number) {
  const { rng } = world;
  const x = rng() * WIDTH;
  const reefness = (x - BORDER[0]) / (BORDER[1] - BORDER[0]);
  const mix = rng() < reefness ? REEF : SHALLOWS;
  let roll = rng() * mix.reduce((sum, [weight]) => sum + weight, 0);
  const [, color, shape] = mix.find(([weight]) => (roll -= weight) < 0) ?? mix[0]!;
  world.food.push({ x, y: rng() * HEIGHT, color, shape, spin: rng() * Math.PI * 2, age });
}

export function newWorld(rng: Rng): World {
  const world: World = {
    rng,
    time: 0,
    nextId: 1,
    blobs: [],
    food: [],
    predators: [],
    puffs: [],
    offers: new Map(),
  };
  for (let i = 0; i < FOOD_PER_SECOND * FOOD_LIFE; i++) addFood(world, rng() * FOOD_LIFE);
  for (let i = 0; i < START_BLOBS; i++)
    addBlob(world, 380 + i * 60, HEIGHT * 0.4, body("red", ["triangle"]));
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
  const { sockets, color } = blob.body;
  for (const mouth of blob.mouths) mouth.left = Math.max(0, mouth.left - dt);
  const open = (shape: Shape) => sockets.findIndex((s, i) => s === shape && !blob.mouths[i]!.left);
  // Blobs feel shape, not colour, so they chase poison just as eagerly.
  const target = nearest(blob, world.food, BLOB_SIGHT, (food) => open(food.shape) >= 0);
  swim(world, blob, target, BLOB_SPEED, 30, dt);
  blob.energy -= upkeep(blob.body) * dt;

  if (!target) return;
  if (Math.hypot(target.x - blob.x, target.y - blob.y) > radiusOf(blob) + FOOD_RADIUS) return;
  blob.mouths[open(target.shape)] = { left: DIGEST, color: target.color };
  world.food.splice(world.food.indexOf(target), 1);
  const result = effect(color, target.color);
  if (result === "food") blob.energy += 1;
  if (result === "poison") {
    blob.energy -= POISON;
    world.puffs.push({ x: blob.x, y: blob.y, age: 0, kind: "poison" });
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
    blob.mouths = blob.body.sockets.map(() => ({ left: 0, color: "red" }));
    return;
  }
  const angle = world.rng() * Math.PI * 2;
  addBlob(world, blob.x + Math.cos(angle) * 24, blob.y + Math.sin(angle) * 24, blob.body);
}

function hunt(world: World, hunter: Predator, dt: number) {
  hunter.energy -= PREDATOR_UPKEEP * dt;
  hunter.digesting = Math.max(0, hunter.digesting - dt);
  const prey = hunter.digesting
    ? undefined
    : nearest(
        hunter,
        world.blobs,
        PREDATOR_SIGHT,
        (blob) => blob.energy > 0 && effect(hunter.color, blob.body.color) !== "nothing",
      );
  swim(world, hunter, prey, PREDATOR_SPEED, PREDATOR_RADIUS, dt);
  if (!prey || Math.hypot(prey.x - hunter.x, prey.y - hunter.y) > PREDATOR_RADIUS) return;
  prey.energy = 0;
  hunter.digesting = PREDATOR_DIGEST;
  if (effect(hunter.color, prey.body.color) === "food") {
    hunter.energy = Math.min(PREDATOR_ENERGY, hunter.energy + 1);
  } else {
    hunter.energy -= PREDATOR_POISON;
    world.puffs.push({ x: hunter.x, y: hunter.y, age: 0, kind: "poison" });
  }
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
  if (rng() < FOOD_PER_SECOND * dt) addFood(world, 0);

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
  const prey = world.blobs.filter((blob) => blob.body.color === "red");
  const room = Math.floor(prey.length / PREY_PER_PREDATOR) - world.predators.length;
  if (room > 0 && rng() < PREDATOR_ARRIVAL * dt) {
    world.predators.push({
      // Arrives from below, somewhere under its prey.
      x: prey[Math.floor(rng() * prey.length)]!.x,
      y: HEIGHT - PREDATOR_RADIUS,
      heading: -Math.PI / 2,
      color: "red",
      energy: PREDATOR_ENERGY,
      digesting: 0,
    });
  }

  for (const puff of world.puffs) puff.age += dt;
  world.puffs = world.puffs.filter((puff) => puff.age < PUFF_SECONDS);
}
