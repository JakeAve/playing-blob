import { expect, test } from "vite-plus/test";
import { conductor, louder, musicFrom, quieter, sceneOf, volumeOf, type Layer } from "./music";
import { adapt, play } from "./play";
import { seeded } from "./sim";

test(
  "over real games every layer is heard, and none of them flaps, and it is mostly calm",
  { timeout: 60_000 },
  () => {
    /** Simulation steps in one bar of music. */
    const BAR = Math.round((4 * 60 * 30) / 68);
    const heard = new Map<Layer, number>();
    let bars = 0;
    let changes = 0;
    let tense = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const arrange = conductor(seeded(seed));
      let steps = 0;
      let before = new Set<Layer>();
      play(seed, 8, adapt, (world) => {
        if (steps++ % BAR || !world.blobs.length) return;
        const bar = arrange(sceneOf(world));
        const now = bar.layers;
        if (bar.tense) tense++;
        expect(now.has("pad")).toBe(true);
        for (const layer of now) heard.set(layer, (heard.get(layer) ?? 0) + 1);
        if (bars++ && [...now].sort().join() !== [...before].sort().join()) changes++;
        before = now;
      });
    }
    for (const layer of ["bass", "drums", "arp", "bells", "bubbles"] as const)
      expect(heard.get(layer)! / bars, layer).toBeGreaterThan(0.15);
    expect(changes / bars).toBeLessThan(0.3);
    expect(tense).toBeGreaterThan(0);
    expect(tense / bars).toBeLessThan(0.33);
  },
);

test("the rocker steps down to off, and back up from the first step", () => {
  let music = { on: true, level: 2 };
  music = quieter(quieter(music));
  expect(volumeOf(music)).toBe(0);
  expect(volumeOf(quieter(music))).toBe(0);
  expect(volumeOf((music = louder(music)))).toBe(1);
  for (let i = 0; i < 9; i++) music = louder(music);
  expect(volumeOf(music)).toBe(4);
  // The switch keeps the step for next time.
  expect(volumeOf({ ...music, on: false })).toBe(0);
  expect(volumeOf(music)).toBe(4);
});

test("music starts on at 2, and a saved choice wins", () => {
  expect(musicFrom(null)).toEqual({ on: true, level: 2 });
  expect(musicFrom({ on: false, level: 3 })).toEqual({ on: false, level: 3 });
  expect(musicFrom({ on: true, level: 9 })).toEqual({ on: true, level: 2 });
});
