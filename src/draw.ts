import {
  FOOD_LIFE,
  FOOD_RADIUS,
  HEIGHT,
  PREDATOR_RADIUS,
  PUFF_SECONDS,
  WIDTH,
  fullAt,
  radiusOf,
  type Body,
  type Color,
  type Predator,
  type Shape,
  type World,
} from "./sim";

type Paint = (name: string) => string;

/** Reads colours from tokens.css, so the canvas has no literals of its own. */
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

/** Each colour also has a mark, so colour is never the only cue. */
function mark(ctx: CanvasRenderingContext2D, color: Color, r: number, ink: string) {
  ctx.fillStyle = ctx.strokeStyle = ink;
  ctx.lineWidth = r * 0.45;
  ctx.beginPath();
  if (color === "red") {
    ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (color === "yellow") {
    ctx.moveTo(-r * 0.8, 0);
    ctx.lineTo(r * 0.8, 0);
    ctx.stroke();
  } else {
    ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawFood(
  ctx: CanvasRenderingContext2D,
  paint: Paint,
  shape: Shape,
  color: Color,
  r: number,
) {
  shapePath(ctx, shape, r);
  ctx.fillStyle = paint(color);
  ctx.fill();
  mark(ctx, color, r * 0.55, paint("ink"));
}

export type Look = {
  body: Body;
  radius: number;
  heading: number;
  /** 0 is starving, 1 is about to split. */
  fullness: number;
  eating?: { left: number; color: Color }[];
  wobble?: number;
};

export function drawBlob(ctx: CanvasRenderingContext2D, paint: Paint, look: Look) {
  const { body, radius: r, heading, fullness, eating, wobble = 0 } = look;
  ctx.save();
  ctx.rotate(heading);

  ctx.beginPath();
  ctx.ellipse(0, 0, r * (1 + wobble), r * (1 - wobble), 0, 0, Math.PI * 2);
  ctx.fillStyle = paint("membrane");
  ctx.fill();
  // The filling: a hungry blob is a hollow one.
  ctx.save();
  ctx.scale(1 + wobble, 1 - wobble);
  ctx.beginPath();
  ctx.arc(0, 0, r * (0.35 + 0.65 * Math.min(1, fullness)), 0, Math.PI * 2);
  ctx.globalAlpha *= 0.85;
  ctx.fillStyle = paint(body.color);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(0, 0, r * (1 + wobble), r * (1 - wobble), 0, 0, Math.PI * 2);
  ctx.lineWidth = r * 0.12;
  ctx.strokeStyle = paint(body.color);
  ctx.stroke();
  mark(ctx, body.color, r * 0.3, paint("ink"));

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
    if (bite?.left) drawFood(ctx, paint, shape, bite.color, r * 0.3);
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
  ctx.strokeStyle = paint(hunter.color);
  ctx.lineWidth = r * 0.12;
  ctx.lineCap = "round";
  for (const side of [-0.5, 0, 0.5]) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, side * r);
    ctx.quadraticCurveTo(
      -r * 1.3,
      side * r + Math.sin(time * 3 + side * 4) * r * 0.3,
      -r * 1.8,
      side * r * 1.3,
    );
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(r * 0.15, 0);
  ctx.arc(0, 0, r, gape, Math.PI * 2 - gape);
  ctx.closePath();
  ctx.fillStyle = paint("predator");
  ctx.fill();
  ctx.lineWidth = r * 0.14;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.translate(-r * 0.35, 0);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
  ctx.fillStyle = paint(hunter.color);
  ctx.fill();
  mark(ctx, hunter.color, r * 0.26, paint("ink"));
  ctx.restore();
}

export function drawOcean(canvas: HTMLCanvasElement, world: World, selected: number | null) {
  const ctx = canvas.getContext("2d")!;
  const paint = paintFrom(canvas);
  const scale = canvas.height / HEIGHT;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  const water = ctx.createLinearGradient(0, 0, WIDTH, 0);
  water.addColorStop(0.3, paint("shallows"));
  water.addColorStop(0.7, paint("reef"));
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (const food of world.food) {
    // Fades in and out over two seconds, and stays quieter than the blobs.
    ctx.globalAlpha = 0.7 * Math.min(1, food.age / 2, (FOOD_LIFE - food.age) / 2);
    ctx.save();
    ctx.translate(food.x, food.y);
    ctx.rotate(food.spin + world.time * 0.3);
    drawFood(ctx, paint, food.shape, food.color, FOOD_RADIUS);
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
      fullness: blob.energy / fullAt(blob.body),
      eating: blob.mouths,
      wobble: 0.05 * Math.sin(world.time * 5 + blob.id),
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
    ctx.lineWidth = puff.kind === "birth" ? 2 : 5;
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, 20 + 26 * t, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawPortrait(canvas: HTMLCanvasElement, body: Body) {
  const size = canvas.clientWidth * devicePixelRatio;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(size / 2, size / 2);
  drawBlob(ctx, paintFrom(canvas), {
    body,
    radius: size * 0.36,
    heading: -Math.PI / 2,
    fullness: 0.8,
  });
}
