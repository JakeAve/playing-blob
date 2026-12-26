import type { Blob, Size, World } from "./sim";

type Point = { x: number; y: number };

/**
 * How the ocean sits on a screen this big. Oceans are stored long side across, so a window
 * taller than it is wide shows them turned a quarter, and turning a phone never touches the game.
 */
export function viewOf(across: number, down: number, world: Size) {
  // The tutorial's ocean can be the other way: longer from top to bottom of a wide space.
  const upright = world.width >= world.height ? down > across : down < across;
  const scale = (upright ? down : across) / world.width;
  return {
    upright,
    scale,
    toScreen: ({ x, y }: Point) =>
      upright ? { x: across - y * scale, y: x * scale } : { x: x * scale, y: y * scale },
    toOcean: ({ x, y }: Point) =>
      upright ? { x: y / scale, y: (across - x) / scale } : { x: x / scale, y: y / scale },
  };
}

/** The blob under a tap on a canvas this big, or none. */
export function blobAt(world: World, across: number, down: number, tap: Point): Blob | undefined {
  const { scale, toOcean } = viewOf(across, down, world);
  const { x, y } = toOcean(tap);
  let best: Blob | undefined;
  // At least a fingertip wide, however small the ocean is drawn.
  let reach = Math.max(36, 24 / scale);
  for (const blob of world.blobs) {
    const distance = Math.hypot(blob.x - x, blob.y - y);
    if (distance < reach) {
      best = blob;
      reach = distance;
    }
  }
  return best;
}
