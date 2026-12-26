import { expect, test } from "vite-plus/test";
import { newWorld, resize, seeded, sizeFor } from "./sim";
import { HEIGHT, WIDTH } from "./tuning";
import { blobAt, viewOf } from "./view";

test("an ocean takes the screen's shape, as big as ever, and the same held either way", () => {
  const { width, height } = sizeFor(844, 390);
  expect(width / height).toBeCloseTo(844 / 390);
  expect(width * height).toBeCloseTo(WIDTH * HEIGHT);
  expect(sizeFor(390, 844)).toEqual({ width, height });
});

test("every corner of the ocean is on the screen, and a tap lands where it looks", () => {
  for (const [across, down] of [
    [390, 844],
    [844, 390],
  ] as const) {
    const size = sizeFor(across, down);
    const { toScreen, toOcean } = viewOf(across, down, size);
    for (const corner of [
      { x: 0, y: 0 },
      { x: size.width, y: size.height },
      { x: 300, y: 500 },
    ]) {
      const seen = toScreen(corner);
      expect(seen.x).toBeGreaterThanOrEqual(-0.001);
      expect(seen.x).toBeLessThanOrEqual(across + 0.001);
      expect(seen.y).toBeGreaterThanOrEqual(-0.001);
      expect(seen.y).toBeLessThanOrEqual(down + 0.001);
      expect(toOcean(seen).x).toBeCloseTo(corner.x);
      expect(toOcean(seen).y).toBeCloseTo(corner.y);
    }
  }
});

test("a new shape moves everything with it and loses nothing", () => {
  const world = newWorld(seeded(1));
  const [food, blobs] = [world.food.length, world.blobs.length];
  resize(world, sizeFor(390, 664));
  expect([world.food.length, world.blobs.length]).toEqual([food, blobs]);
  for (const { x, y } of [...world.food, ...world.blobs]) {
    expect(x).toBeLessThanOrEqual(world.width);
    expect(y).toBeLessThanOrEqual(world.height);
  }
});

test("a tap finds the blob nearest to it, and none out in the open", () => {
  const world = newWorld(seeded(1), sizeFor(390, 844));
  const blob = world.blobs[2]!;
  const at = viewOf(390, 844, world).toScreen(blob);
  expect(blobAt(world, 390, 844, at)).toBe(blob);
  expect(blobAt(world, 390, 844, { x: 20, y: 830 })).toBeUndefined();
});
