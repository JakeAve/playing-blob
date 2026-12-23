// Pure game rules: no DOM, no canvas. All randomness comes in through `rng`.

export const THREATS = {
  heat: "Heat wave",
  antibiotic: "Antibiotic",
  famine: "Famine",
  phage: "Phage swarm",
} as const;
export type Threat = keyof typeof THREATS;
export const THREAT_KEYS = Object.keys(THREATS) as Threat[];

export type Stats = Record<Threat | "growth", number>;

export const TRAITS = {
  division: {
    name: "Fast division",
    blurb: "Split sooner, starve sooner.",
    fx: { growth: 3, famine: -1 },
  },
  photosynthesis: {
    name: "Photosynthesis",
    blurb: "Free energy, delicate machinery.",
    fx: { growth: 2, famine: 1, heat: -1 },
  },
  plasmid: {
    name: "Plasmid swapping",
    blurb: "Share good genes, and let viruses in.",
    fx: { growth: 1, antibiotic: 2, phage: -1 },
  },
  heatshock: {
    name: "Heat-shock proteins",
    blurb: "Refold what the heat unfolds.",
    fx: { heat: 3, growth: -1 },
  },
  wall: {
    name: "Thick cell wall",
    blurb: "Hard to poison, slow to build.",
    fx: { antibiotic: 3, growth: -1 },
  },
  fat: {
    name: "Fat reserves",
    blurb: "A packed lunch. It cooks easily.",
    fx: { famine: 3, heat: -1 },
  },
  crispr: { name: "CRISPR", blurb: "Remember every virus you meet.", fx: { phage: 3, growth: -1 } },
  flagella: {
    name: "Flagella",
    blurb: "Swim to food. Phages love a tail.",
    fx: { famine: 2, growth: 1, phage: -1 },
  },
  receptors: {
    name: "Shed receptors",
    blurb: "Nothing to grab, for phage or food.",
    fx: { phage: 3, famine: -1 },
  },
  biofilm: {
    name: "Biofilm",
    blurb: "Slime together, stay together.",
    fx: { heat: 2, antibiotic: 2, growth: -1 },
  },
  spores: {
    name: "Spores",
    blurb: "Sit out the bad times.",
    fx: { heat: 1, antibiotic: 1, famine: 1, phage: 1, growth: -1 },
  },
} satisfies Record<string, { name: string; blurb: string; fx: Partial<Stats> }>;
export type Trait = keyof typeof TRAITS;
export const TRAIT_KEYS = Object.keys(TRAITS) as Trait[];

export type Rng = () => number;
export type Event = { threat: Threat; power: number };
export type State = {
  turn: number;
  population: number;
  stats: Stats;
  traits: Partial<Record<Trait, number>>;
  /** Upcoming events; forecast[0] hits at the end of this turn. */
  forecast: Event[];
  offers: Trait[];
  status: "playing" | "won" | "extinct";
};
export type Turn = { trait: Trait; event: Event; grown: number; survivors: number; state: State };

export const GOAL = 20;
const START = 100;
const EXTINCT_BELOW = 10;
const FORECAST = 3;

/** Seedable RNG (mulberry32). */
export function seeded(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(items: readonly T[], rng: Rng): T => items[Math.floor(rng() * items.length)]!;

function rollEvent(turn: number, rng: Rng): Event {
  return { threat: pick(THREAT_KEYS, rng), power: 1 + Math.floor(turn * 0.5 + rng() * 2) };
}

function rollOffers(rng: Rng): Trait[] {
  const pool = [...TRAIT_KEYS];
  return Array.from({ length: 3 }, () => pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
}

export function newGame(rng: Rng): State {
  return {
    turn: 1,
    population: START,
    stats: { growth: 0, heat: 0, antibiotic: 0, famine: 0, phage: 0 },
    traits: {},
    forecast: Array.from({ length: FORECAST }, (_, i) => rollEvent(1 + i, rng)),
    offers: rollOffers(rng),
    status: "playing",
  };
}

export const growthFactor = (stats: Stats) => Math.max(1.1, 2 + stats.growth * 0.2);

/** Fraction of the colony an event kills. */
export const lethality = (stats: Stats, { threat, power }: Event) =>
  Math.min(0.97, Math.max(0.05, 0.4 + 0.12 * (power - stats[threat])));

export function mutate(stats: Stats, trait: Trait): Stats {
  const next = { ...stats };
  for (const [key, amount] of Object.entries(TRAITS[trait].fx)) next[key as keyof Stats] += amount;
  return next;
}

/** Play one generation: mutate, grow, get hit, then reveal the next turn. */
export function step(state: State, trait: Trait, rng: Rng): Turn {
  if (state.status !== "playing" || !state.offers.includes(trait))
    throw new Error(`Illegal move: ${trait}`);
  const stats = mutate(state.stats, trait);
  const event = state.forecast[0]!;
  const grown = Math.round(state.population * growthFactor(stats));
  const survivors = Math.round(grown * (1 - lethality(stats, event)));
  const status = survivors < EXTINCT_BELOW ? "extinct" : state.turn >= GOAL ? "won" : "playing";
  return {
    trait,
    event,
    grown,
    survivors,
    state: {
      turn: status === "playing" ? state.turn + 1 : state.turn,
      population: status === "extinct" ? 0 : survivors,
      stats,
      traits: { ...state.traits, [trait]: (state.traits[trait] ?? 0) + 1 },
      forecast: [...state.forecast.slice(1), rollEvent(state.turn + FORECAST, rng)],
      offers: rollOffers(rng),
      status,
    },
  };
}
