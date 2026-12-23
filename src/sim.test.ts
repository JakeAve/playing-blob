import { expect, test } from "vite-plus/test";
import {
  growthFactor,
  lethality,
  mutate,
  newGame,
  seeded,
  step,
  type Rng,
  type State,
  type Trait,
} from "./sim";

type Player = (state: State, rng: Rng) => Trait;

const random: Player = (s, rng) => s.offers[Math.floor(rng() * s.offers.length)]!;

/** Reads the whole forecast and picks the offer with the best expected population. */
const planner: Player = (s) => {
  const value = (trait: Trait) => {
    const stats = mutate(s.stats, trait);
    return s.forecast.reduce((n, e) => n * growthFactor(stats) * (1 - lethality(stats, e)), 1);
  };
  return s.offers.reduce((a, b) => (value(b) > value(a) ? b : a));
};

function play(player: Player, seed: number): State {
  const rng = seeded(seed);
  let state = newGame(rng);
  while (state.status === "playing") state = step(state, player(state, rng), rng).state;
  return state;
}

const run = (player: Player) => Array.from({ length: 500 }, (_, seed) => play(player, seed));
const winRate = (games: State[]) => games.filter((g) => g.status === "won").length / games.length;

test("planning beats guessing, and neither is a foregone conclusion", () => {
  const guessed = run(random);
  const planned = run(planner);
  const turns = guessed.map((g) => g.turn).sort((a, b) => a - b);
  expect(winRate(guessed)).toBeLessThan(0.25);
  expect(winRate(planned)).toBeGreaterThan(0.4);
  expect(winRate(planned)).toBeLessThan(0.9);
  expect(turns[250]).toBeGreaterThan(4);
});

test("same seed, same game", () => {
  expect(play(random, 7)).toEqual(play(random, 7));
});

test("a trait that is not on offer is refused", () => {
  const rng = seeded(1);
  const state = { ...newGame(rng), offers: ["wall"] as Trait[] };
  expect(() => step(state, "spores", rng)).toThrow("Illegal move");
});
