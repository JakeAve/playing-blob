import type { Size } from "./sim";

type Point = { x: number; y: number };

/**
 * How the ocean sits on a screen this big. Oceans are stored long side across, so a window
 * taller than it is wide shows them turned a quarter, and turning a phone never touches the game.
 */
export function viewOf(across: number, down: number, world: Size) {
  const upright = down > across;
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
