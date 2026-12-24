// Every number that decides who eats, splits, starves or gets eaten. Change the game here.
// Distances are in world units, times in seconds, speeds in units a second. Energy is
// counted in meals. A Span is [lowest, highest], and each use draws a number in between.

export type Span = readonly [number, number];

// ---- Energy: what a blob gains ----

/** From one piece of food. */
export const MEAL = 1;
/** Lost by eating poison. */
export const POISON = 0.4;

// ---- Energy: what a blob burns every second ----

/** A plain blob: one color, one receptor, no body parts. */
export const UPKEEP = 0.04;
/** More for each extra color or receptor... */
export const DIET_UPKEEP = 0.015;
/** ...and a little for each tail, eyespots and cilia, even at rest. */
export const PART_UPKEEP = 0.002;
/** More for each tail while fleeing, or chasing food within normal sight. */
export const TAIL_EFFORT = 0.025;
/** More for eyespots while they ripple at a predator. */
export const ALARM_EFFORT = 0.04;
/** More for cilia while they bristle at poison. Above 0.02, eating the poison is cheaper. */
export const BRISTLE_EFFORT = 0.01;

// ---- Splitting ----

/** What each of the two blobs has after a split. A blob splits once it has enough for both. */
export const BIRTH_ENERGY = 2;
/** The same with budding: splits sooner, but a new plain blob starves in an average famine. */
export const BUD_ENERGY = 1.5;
/** And with a vacuole: splits later, but a new plain blob can outlast any famine of ordinary length. */
export const VACUOLE_ENERGY = 3;
/** More needed to split for each extra color or receptor. */
export const DIET_FULL = 1;
/** How far from its twin a new blob appears. */
export const TWIN_GAP = 24;

// ---- Eating and senses ----

/** How long a receptor is shut after a meal, and after poison. */
export const DIGEST = 1.5;
export const POISON_DIGEST = 6;
/** How far off a blob finds food, without eyespots and with them. */
export const BLOB_SIGHT = 170;
export const EYE_SIGHT = 280;
/** How close a predator gets before eyespots notice. */
export const AWARE = 230;
/** How close poison gets before cilia bristle. */
export const WARY = 110;
/**
 * Blobs aim where moving food will be, up to this many seconds ahead. Any further and
 * colonies hold station at the edge.
 */
export const AIM_AHEAD = 0.6;

// ---- Blob size and movement ----

/** A blob's radius when starving, and how much a full one adds. Bigger blobs reach more food. */
export const EMPTY_RADIUS = 19;
export const SWELL = 9;
/** Room blobs keep between them, and how hard they push for it each step. */
export const ELBOW_ROOM = 4;
export const NUDGE = 0.08;
export const BLOB_SPEED = 32;
/**
 * Each tail adds this much of the plain speed: two outswim a predator, one doesn't quite.
 * The captions in words.ts say so too.
 */
export const TAIL = 0.45;
export const MAX_TAILS = 2;
/** How sharply blobs and predators turn towards what they're after. */
export const TURN = 4;
/** With nothing to go after, they slow to this share of their speed... */
export const IDLE_PACE = 0.5;
/** ...and meander: how sharply, how quickly from side to side, and how far out of step. */
export const MEANDER = 0.8;
export const MEANDER_RATE = 0.7;
export const MEANDER_PHASE = 2.4;
/** How near the edge of the ocean a blob can go. */
export const BLOB_MARGIN = 30;
/** How near a wall a fleeing blob starts to bend along it, and how strongly. */
export const WALL = 120;
export const WALL_PUSH = 1.5;

// ---- Evolving ----

/** How many changes of diet, and of body parts, are on offer at once. */
export const DIET_OFFERS = 3;
export const PART_OFFERS = 1;
/** Seconds a species' offers last before a new set is drawn. */
export const OFFERS_LAST = 30;

// ---- Predators ----

export const PREDATOR_SPEED = 52;
export const PREDATOR_SIGHT = 300;
/** How long it rests after a meal. */
export const PREDATOR_DIGEST = 3.5;
export const PREDATOR_RADIUS = 46;
/** Clear of the edge, tail and all. */
export const PREDATOR_GONE = PREDATOR_RADIUS * 2;
/** Chances of a predator having one, two or three colors are these shares of the list. */
export const PREDATOR_COLORS = [1, 1, 1, 2, 2, 3];
/** The same for a swarm. Never all three, so there is always a way to be safe from one. */
export const SWARM_COLORS = [1, 1, 2];
export const SWARM_SIZE = [4, 5, 6, 7];

// ---- Food ----

/** For each kind of food in the ocean, in a wave of ordinary pace. */
export const FOOD_PER_SECOND = 2.8;
/** The ocean carries this many foods at once, so losing one matters. */
export const MOST_FOODS = 5;
/** Now and then all food thins out at once, to this share of the usual. */
export const FAMINE_FOOD = 0.15;
/** How fast a wave of food crosses the ocean. Each wave has its own pace. */
export const PACE: Span = [20, 95];
/** Until tails are on offer, so a fast wave can't starve a colony with no answer to it. */
export const EARLY_PACE: Span = [35, 60];
export const ORDINARY_PACE = 47;
/** Pieces of one wave don't keep perfect step. */
export const RAGGED: Span = [0.85, 1.15];
/** How far, in radians, a piece can stray from the direction its kind is heading. */
export const STRAY: Span = [-0.3, 0.3];
export const FOOD_RADIUS = 9;
/** How far past the edge food starts, and how far past it is gone. */
export const FOOD_ENTERS = FOOD_RADIUS * 2;
export const FOOD_GONE = FOOD_RADIUS * 2.5;

// ---- When things happen ----
// The ocean's own clocks. They never look at the colony: luck is part of natural selection.

export const FIRST_FOOD: Span = [20, 35];
export const NEW_FOOD_GAP: Span = [40, 130];
/** How long a food keeps coming, and how long it then stays away. */
export const FOOD_STAY: Span = [90, 260];
export const FOOD_AWAY: Span = [20, 60];
/** Tides of poison. */
export const TIDE_GAP: Span = [50, 160];
export const TIDE_STAY: Span = [15, 40];
/** Lone predators. */
export const VISIT_GAP: Span = [25, 110];
export const VISIT_STAY: Span = [25, 60];
export const FAMINE_GAP: Span = [110, 260];
export const FAMINE_STAY: Span = [25, 55];
/** Packs of predators, all after the same colors. */
export const SWARM_GAP: Span = [110, 260];
export const SWARM_STAY: Span = [18, 32];

// ---- The long game ----
// With age, famines get longer and swarms bigger, without end. No colony lasts forever.

/** Until the ocean is this old, both stay as they are above. It takes 30 to 60 minutes to find a groove. */
export const CALM = 3600;
/**
 * From then on, each time this passes adds their ordinary length and size once more. At 300 the
 * hardiest species lasts about 30 minutes more, and at 600 about an hour.
 */
export const HARSHER_EVERY = 300;

// ---- The opening ----
// Brings in one new thing at a time: a shape, poison, a color, then a lone predator. Each
// sets the clock for the one after it, so the order never changes. The predator starts
// every other clock.

export const SHAPE_TO_TIDE: Span = [30, 45];
export const FIRST_TIDE_STAY: Span = [15, 20];
export const TIDE_TO_COLOR: Span = [15, 30];
export const COLOR_TO_VISIT: Span = [45, 70];
export const FIRST_VISIT_STAY: Span = [20, 30];
/** After that first predator: how soon each food stops, and the first famine and swarm come. */
export const VISIT_TO_FOOD_STOP: Span = [10, 150];
export const VISIT_TO_FAMINE: Span = [40, 150];
export const VISIT_TO_SWARM: Span = [60, 190];

// ---- The start ----

/** Every ocean is as big as this one, but shaped like the window it's in. */
export const WIDTH = 2000;
export const HEIGHT = 900;
export const START_FOOD = 85;
export const START_BLOBS = 5;
/** They start in a row: where it begins, the gap between them, and how far down it is. */
export const START_LEFT = 380;
export const START_GAP = 60;
export const START_DOWN = 0.4;

// ---- Keeping time ----

/** The game moves in steps this long. */
export const STEP = 1 / 30;
/** Between population counts. A species that comes and goes in between is missed. */
export const CENSUS_GAP = 1;
/** How long the burst from a bite, birth or death shows. */
export const PUFF_SECONDS = 0.7;
