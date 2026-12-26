import {
  radiusOf,
  splitsAt,
  type Body,
  type Color,
  type FoodKind,
  type Predator,
  type Shape,
  type World,
} from "./sim";
import { FOOD_RADIUS, PREDATOR_RADIUS, PUFF_SECONDS, WARY } from "./tuning";
import { viewOf } from "./view";

type Paint = (name: string) => string;

/** Reads colors from tokens.css, so the canvas has no literals of its own. */
export function paintFrom(element: Element): Paint {
  const style = getComputedStyle(element);
  const cache = new Map<string, string>();
  return (name) => {
    let value = cache.get(name);
    if (value === undefined)
      cache.set(name, (value = style.getPropertyValue(`--color-${name}`).trim()));
    return value;
  };
}

function shapePath(ctx: CanvasRenderingContext2D, shape: Shape, r: number) {
  ctx.beginPath();
  if (shape === "circle") ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
  else if (shape === "square") ctx.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
  else {
    ctx.moveTo(r * 1.2, 0);
    ctx.lineTo(-r * 0.75, r * 1.05);
    ctx.lineTo(-r * 0.75, -r * 1.05);
  }
  ctx.closePath();
}

/** A ring of spikes following each shape's outline, for a radius of 1. */
function spikes(shape: Shape): Path2D {
  const corners: Record<Exclude<Shape, "circle">, [number, number][]> = {
    triangle: [
      [1.2, 0],
      [-0.75, 1.05],
      [-0.75, -1.05],
    ],
    square: [
      [-0.85, -0.85],
      [0.85, -0.85],
      [0.85, 0.85],
      [-0.85, 0.85],
    ],
  };
  const path = new Path2D();
  // Few enough that the shape underneath still reads: one on each corner and side.
  const around = { triangle: 12, circle: 20, square: 16 }[shape];
  for (let i = 0; i < around; i++) {
    const at = i / around;
    let x = Math.cos(at * Math.PI * 2);
    let y = Math.sin(at * Math.PI * 2);
    if (shape !== "circle") {
      const points = corners[shape];
      const side = Math.floor(at * points.length);
      const along = at * points.length - side;
      const [ax, ay] = points[side]!;
      const [bx, by] = points[(side + 1) % points.length]!;
      x = ax + (bx - ax) * along;
      y = ay + (by - ay) * along;
    }
    const reach = i % 2 ? 1 : 1.6;
    path.lineTo(x * reach, y * reach);
  }
  path.closePath();
  return path;
}
const SPIKES: Record<Shape, Path2D> = {
  triangle: spikes("triangle"),
  circle: spikes("circle"),
  square: spikes("square"),
};

/** Food is smooth and solid. Poison is spiky with a dark center. */
function drawFood(
  ctx: CanvasRenderingContext2D,
  paint: Paint,
  food: { shape: Shape; color: Color; poison: boolean },
  r: number,
) {
  ctx.fillStyle = paint(food.color);
  if (!food.poison) {
    shapePath(ctx, food.shape, r);
    ctx.fill();
    return;
  }
  ctx.save();
  ctx.scale(r * 1.15, r * 1.15);
  ctx.fill(SPIKES[food.shape]);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
  ctx.fillStyle = paint("ink");
  ctx.fill();
}

export type Look = {
  body: Body;
  radius: number;
  heading: number;
  /** 0 is starving, 1 is about to split. */
  fullness: number;
  eating?: { left: number; color: Color; poison: boolean }[];
  time?: number;
  /** Where the threat is, if it senses one, in the ocean's own directions. */
  gaze?: number;
  /** How near the poison it senses is: 0 is none, 1 is touching. */
  bristle?: number;
};

export function drawBlob(ctx: CanvasRenderingContext2D, paint: Paint, look: Look) {
  const { body, radius: r, heading, fullness, eating, time = 0, gaze, bristle = 0 } = look;
  ctx.save();
  ctx.rotate(heading);

  // The same tails predators have: more of them, faster.
  ctx.strokeStyle = paint(body.colors[0]!);
  ctx.lineWidth = r * 0.17;
  ctx.lineCap = "round";
  for (let i = 0; i < body.tails; i++) {
    const side = body.tails === 1 ? 0 : i - 0.5;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, side * r);
    ctx.quadraticCurveTo(
      -r * 1.4,
      side * r * 1.2 + Math.sin(time * 6 + i) * r * 0.45,
      -r * 1.95,
      side * r * 1.5,
    );
    ctx.stroke();
  }

  // Cilia sense poison: short and still when calm, longer and trembling the nearer it is.
  if (body.wary) {
    ctx.strokeStyle = paint("select");
    ctx.lineWidth = r * 0.08;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      if (body.sockets.some((_, s) => (s * 12) / body.sockets.length === i)) continue;
      const at = (i * Math.PI) / 6 + bristle * 0.06 * Math.sin(time * 22 + i * 2);
      const tip = r * (1.27 + 0.4 * bristle);
      ctx.moveTo(Math.cos(at) * r * 1.06, Math.sin(at) * r * 1.06);
      ctx.lineTo(Math.cos(at) * tip, Math.sin(at) * tip);
    }
    ctx.stroke();
  }

  // A bud swells on one side, clear of every receptor, until it is ready to split off.
  if (body.splitting === "budding") {
    ctx.beginPath();
    ctx.arc(r * 0.56, r * 0.97, r * (0.2 + 0.3 * Math.min(1, fullness)), 0, Math.PI * 2);
    ctx.fillStyle = paint(body.colors.at(-1)!);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = paint("membrane");
  ctx.fill();
  // The filling: a hungry blob is a hollow one. Each color it can eat gets a slice.
  const slice = (Math.PI * 2) / body.colors.length;
  const filled = r * (0.35 + 0.65 * Math.min(1, fullness));
  body.colors.forEach((color, i) => {
    const from = i * slice - Math.PI / 2;
    ctx.save();
    ctx.fillStyle = ctx.strokeStyle = paint(color);
    ctx.beginPath();
    if (body.colors.length > 1) ctx.moveTo(0, 0);
    ctx.arc(0, 0, filled, from, from + slice);
    ctx.globalAlpha *= 0.85;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = paint(color);
    ctx.lineWidth = r * 0.12;
    ctx.beginPath();
    ctx.arc(0, 0, r, from, from + slice);
    ctx.stroke();
  });
  // A vacuole: a bubble of stored food that shrinks as it is used up. It makes room for eyespots,
  // and is a pale tint of the blob's own color, because theirs is white.
  if (body.splitting === "vacuole") {
    const size = r * (body.aware ? 0.28 : 0.44);
    const out = r * (body.aware ? 0.64 : 0.34);
    // Never so small that its color is lost, or it looks like an eye.
    const stored = size * (0.45 + 0.37 * Math.min(1, Math.max(0, fullness)));
    ctx.save();
    ctx.translate(out * 0.5, out * 0.87);
    ctx.lineWidth = r * 0.08;
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, Math.PI * 2);
    ctx.fillStyle = paint("ink");
    ctx.fill();
    // The color, then a wash of white over it.
    for (const [color, alpha] of [
      [body.colors[0]!, 1],
      ["select", 0.6],
    ] as const) {
      ctx.save();
      ctx.globalAlpha *= alpha;
      ctx.fillStyle = ctx.strokeStyle = paint(color);
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, stored, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  // Eyespots: a small core with a faint ring. Alarmed, it sends ripples at the threat.
  if (body.aware) {
    const alarmed = gaze !== undefined;
    ctx.fillStyle = ctx.strokeStyle = paint("select");
    ctx.beginPath();
    ctx.arc(0, 0, r * (alarmed ? 0.25 : 0.21), 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.globalAlpha *= 0.55;
    ctx.lineWidth = r * 0.06;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    for (let i = 0; alarmed && i < 3; i++) {
      // Each travels outwards, thinning and fading as it goes.
      const out = (time * 0.7 + i / 3) % 1;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, out * 6) * (1 - out * 0.85);
      ctx.lineWidth = r * (0.16 - 0.09 * out);
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.4 + out), gaze - heading - 0.55, gaze - heading + 0.55);
      ctx.stroke();
      ctx.restore();
    }
  }

  body.sockets.forEach((shape, i) => {
    ctx.save();
    ctx.rotate((i / body.sockets.length) * Math.PI * 2);
    ctx.translate(r * 0.88, 0);
    shapePath(ctx, shape, r * 0.36);
    ctx.fillStyle = paint("socket");
    ctx.fill();
    ctx.lineWidth = r * 0.1;
    ctx.strokeStyle = paint("socket-rim");
    ctx.stroke();
    const bite = eating?.[i];
    if (bite?.left) drawFood(ctx, paint, { ...bite, shape }, r * 0.3);
    ctx.restore();
  });
  ctx.restore();
}

function drawPredator(ctx: CanvasRenderingContext2D, paint: Paint, hunter: Predator, time: number) {
  const r = PREDATOR_RADIUS;
  const gape = hunter.digesting ? 0.06 : 0.42 + 0.12 * Math.sin(time * 4);
  ctx.save();
  ctx.translate(hunter.x, hunter.y);
  ctx.rotate(hunter.heading);
  const { colors } = hunter;
  ctx.lineWidth = r * 0.12;
  ctx.lineCap = "round";
  [-0.5, 0, 0.5].forEach((side, i) => {
    ctx.strokeStyle = paint(colors[i % colors.length]!);
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, side * r);
    ctx.quadraticCurveTo(
      -r * 1.3,
      side * r + Math.sin(time * 3 + side * 4) * r * 0.3,
      -r * 1.8,
      side * r * 1.3,
    );
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.moveTo(r * 0.15, 0);
  ctx.arc(0, 0, r, gape, Math.PI * 2 - gape);
  ctx.closePath();
  ctx.fillStyle = paint("predator");
  ctx.fill();
  // Its outline and eye are split between the colors it eats.
  ctx.lineWidth = r * 0.14;
  ctx.lineJoin = "round";
  const jaw = Math.PI * 2 - gape * 2;
  colors.forEach((color, i) => {
    ctx.strokeStyle = paint(color);
    ctx.beginPath();
    if (i === 0) ctx.moveTo(r * 0.15, 0);
    ctx.arc(0, 0, r, gape + (jaw * i) / colors.length, gape + (jaw * (i + 1)) / colors.length);
    if (i === colors.length - 1) ctx.lineTo(r * 0.15, 0);
    ctx.stroke();
  });
  ctx.translate(-r * 0.35, 0);
  colors.forEach((color, i) => {
    const slice = (Math.PI * 2) / colors.length;
    ctx.fillStyle = paint(color);
    ctx.beginPath();
    if (colors.length > 1) ctx.moveTo(0, 0);
    ctx.arc(0, 0, r * 0.32, i * slice, (i + 1) * slice);
    ctx.fill();
  });
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.13, 0, Math.PI * 2);
  ctx.fillStyle = paint("ink");
  ctx.fill();
  ctx.restore();
}

export function drawOcean(canvas: HTMLCanvasElement, world: World, selected: number | null) {
  const ctx = canvas.getContext("2d")!;
  const paint = paintFrom(canvas);
  const { upright, scale } = viewOf(canvas.width, canvas.height, world);

  // Always light at the top of the screen, so it's painted before the ocean is turned.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const water = ctx.createLinearGradient(0, 0, 0, canvas.height);
  water.addColorStop(0, paint("water-top"));
  water.addColorStop(1, paint("water-deep"));
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (upright) ctx.setTransform(0, scale, -scale, 0, canvas.width, 0);
  else ctx.setTransform(scale, 0, 0, scale, 0, 0);

  for (const food of world.food) {
    // Quieter than the blobs.
    ctx.globalAlpha = 0.85;
    ctx.save();
    ctx.translate(food.x, food.y);
    ctx.rotate(food.spin + world.time * 0.3);
    drawFood(ctx, paint, food, FOOD_RADIUS);
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  for (const blob of world.blobs) {
    ctx.save();
    ctx.translate(blob.x, blob.y);
    const radius = radiusOf(blob);
    drawBlob(ctx, paint, {
      body: blob.body,
      radius,
      heading: blob.heading,
      fullness: blob.energy / splitsAt(blob),
      eating: blob.mouths,
      time: world.time + blob.id,
      gaze: blob.threat ? Math.atan2(blob.threat.y - blob.y, blob.threat.x - blob.x) : undefined,
      // Fully stretched by half way in, so it shows well before the poison arrives.
      bristle: blob.poison
        ? Math.min(1, 2 - (2 * Math.hypot(blob.poison.x - blob.x, blob.poison.y - blob.y)) / WARY)
        : 0,
    });
    ctx.strokeStyle = paint("select");
    if (blob.change) {
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -world.time * 12;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (blob.id === selected) {
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, radius + 20, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const hunter of world.predators) drawPredator(ctx, paint, hunter, world.time);

  for (const puff of world.puffs) {
    const t = puff.age / PUFF_SECONDS;
    ctx.globalAlpha = 0.7 * (1 - t);
    ctx.strokeStyle = paint(`puff-${puff.kind}`);
    ctx.beginPath();
    if (puff.kind === "meal" || puff.kind === "poison") {
      // A burst of rays from the bite. Only the color says whether it was good.
      ctx.globalAlpha = 1 - t;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      for (let i = 0; i < 8; i++) {
        const x = Math.cos((i * Math.PI) / 4);
        const y = Math.sin((i * Math.PI) / 4);
        ctx.moveTo(puff.x + x * (8 + 22 * t), puff.y + y * (8 + 22 * t));
        ctx.lineTo(puff.x + x * (16 + 24 * t), puff.y + y * (16 + 24 * t));
      }
      ctx.stroke();
      continue;
    }
    ctx.lineWidth = puff.kind === "birth" ? 2 : 5;
    ctx.arc(puff.x, puff.y, 20 + 26 * t, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawPortrait(canvas: HTMLCanvasElement, body: Body, fullness = 0.8) {
  const size = canvas.clientWidth * devicePixelRatio;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  // Off center, to leave room for tails.
  ctx.translate(size / 2, size * 0.42);
  drawBlob(ctx, paintFrom(canvas), {
    body,
    radius: size * 0.29,
    heading: -Math.PI / 2,
    fullness,
  });
}

/** One piece of food, point up. */
export function drawMeal(canvas: HTMLCanvasElement, food: FoodKind) {
  const size = canvas.clientWidth * devicePixelRatio;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(size / 2, size / 2);
  ctx.rotate(-Math.PI / 2);
  drawFood(ctx, paintFrom(canvas), { ...food, poison: false }, size * 0.35);
}
