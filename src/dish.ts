import { seeded, type State, type Threat, type Turn } from "./sim";

const MAX_CELLS = 260;
const GROW_MS = 900;
const EVENT_MS = 1300;

/** Cube root, so a halving is visible but a thriving colony still fits. */
const cellsFor = (population: number) => Math.min(MAX_CELLS, Math.round(8 * Math.cbrt(population)));

/** Fixed sunflower layout in a unit circle; colonies fill it from the middle out. */
const jitter = seeded(42);
const SLOTS = Array.from({ length: MAX_CELLS }, (_, i) => {
  const radius = 0.9 * Math.sqrt((i + 0.5) / MAX_CELLS);
  const angle = i * 2.39996;
  return {
    x: radius * Math.cos(angle) + (jitter() - 0.5) * 0.02,
    y: radius * Math.sin(angle) + (jitter() - 0.5) * 0.02,
    tilt: jitter() * Math.PI * 2,
  };
});

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function createDish(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  let traits: State["traits"] = {};
  let alive = new Set<number>();
  // What the current animation frame is doing to individual cells.
  let born = new Set<number>();
  let dying = new Set<number>();
  let progress = 1;
  let threat: Threat | null = null;
  let frame = 0;

  function drawCell(slot: number, size: number, scale: number, color: (name: string) => string) {
    const { x, y, tilt } = SLOTS[slot]!;
    const doomed = dying.has(slot);
    const length = size * (traits.division ? 1.25 : 1);
    const width = size * (traits.fat ? 0.66 : 0.48);

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(scale, scale);
    ctx.strokeStyle = color("cell-edge");
    ctx.lineWidth = size * 0.05;

    if (traits.flagella) {
      ctx.beginPath();
      ctx.moveTo(-length / 2, 0);
      ctx.bezierCurveTo(
        -length * 0.75,
        width * 0.7,
        -length * 0.9,
        -width * 0.7,
        -length * 1.15,
        width * 0.2,
      );
      ctx.stroke();
    }
    if (!traits.receptors) {
      // Surface receptors: the hairs phages grab, until they are shed.
      ctx.beginPath();
      for (const offset of [-0.25, 0, 0.25]) {
        ctx.moveTo(length * offset, -width * 0.68);
        ctx.lineTo(length * offset, width * 0.68);
      }
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.roundRect(-length / 2, -width / 2, length, width, width / 2);
    ctx.fillStyle =
      doomed && threat ? color(threat) : color(traits.photosynthesis ? "cell-photo" : "cell");
    ctx.fill();
    ctx.lineWidth = size * (traits.wall ? 0.15 : 0.05);
    ctx.stroke();

    ctx.lineWidth = size * 0.05;
    if (traits.division) {
      ctx.beginPath();
      ctx.moveTo(0, -width / 2);
      ctx.lineTo(0, width / 2);
      ctx.stroke();
    }
    const dot = (dx: number, radius: number, name: string) => {
      ctx.beginPath();
      ctx.arc(dx * length, 0, radius * size, 0, Math.PI * 2);
      ctx.fillStyle = color(name);
      ctx.fill();
    };
    if (traits.fat) dot(-0.24, 0.14, "cell-detail");
    if (traits.heatshock) dot(0.06, 0.09, "heat");
    if (traits.spores) dot(0.27, 0.13, "cell-edge");
    ctx.strokeStyle = color("cell-detail");
    if (traits.plasmid) {
      ctx.beginPath();
      ctx.arc(length * 0.24, 0, size * 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (traits.crispr) {
      ctx.beginPath();
      for (const offset of [-0.1, -0.02, 0.06]) {
        ctx.moveTo(length * offset, -width * 0.28);
        ctx.lineTo(length * offset, width * 0.28);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function draw() {
    const { width, height } = canvas;
    if (!width || !height) return;
    const style = getComputedStyle(canvas);
    const cache = new Map<string, string>();
    const color = (name: string) => {
      let value = cache.get(name);
      if (!value) cache.set(name, (value = style.getPropertyValue(`--color-${name}`).trim()));
      return value;
    };

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const radius = Math.min(width, height) / 2;
    ctx.setTransform(radius, 0, 0, radius, width / 2, height / 2);

    ctx.beginPath();
    ctx.arc(0, 0, 0.98, 0, Math.PI * 2);
    ctx.fillStyle = color("agar");
    ctx.fill();
    ctx.lineWidth = 0.025;
    ctx.strokeStyle = color("agar-rim");
    ctx.stroke();

    const scaleOf = (slot: number) => {
      if (born.has(slot)) return clamp01(progress);
      if (dying.has(slot)) return 1 - clamp01((progress - 0.5) * 2);
      return 1;
    };
    if (traits.biofilm) {
      ctx.fillStyle = color("slime");
      ctx.beginPath();
      for (const slot of alive) {
        const { x, y } = SLOTS[slot]!;
        const r = 0.09 * scaleOf(slot);
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    for (const slot of alive) drawCell(slot, 0.092, scaleOf(slot), color);

    if (threat) {
      // One slow swell, never a flash.
      ctx.globalAlpha = 0.35 * Math.sin(Math.PI * clamp01(progress));
      ctx.beginPath();
      ctx.arc(0, 0, 0.967, 0, Math.PI * 2);
      ctx.fillStyle = color(threat);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  const animate = (ms: number) =>
    new Promise<void>((resolve) => {
      let start: number | undefined;
      const tick = (now: number) => {
        start ??= now;
        progress = Math.min(1, (now - start) / ms);
        draw();
        if (progress < 1) frame = requestAnimationFrame(tick);
        else resolve();
      };
      frame = requestAnimationFrame(tick);
    });

  function grow(population: number) {
    born = new Set();
    for (let slot = 0; slot < MAX_CELLS && alive.size < cellsFor(population); slot++) {
      if (!alive.has(slot)) {
        alive.add(slot);
        born.add(slot);
      }
    }
  }

  function doom(population: number) {
    dying = new Set();
    const candidates = [...alive];
    while (alive.size - dying.size > cellsFor(population)) {
      dying.add(candidates.splice(Math.floor(Math.random() * candidates.length), 1)[0]!);
    }
  }

  function settle() {
    for (const slot of dying) alive.delete(slot);
    born = new Set();
    dying = new Set();
    threat = null;
    progress = 1;
    draw();
  }

  const observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry!.contentRect;
    canvas.width = Math.round(width * devicePixelRatio);
    canvas.height = Math.round(height * devicePixelRatio);
    draw();
  });
  observer.observe(canvas);
  const scheme = matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", draw);

  return {
    reset(state: State) {
      traits = state.traits;
      alive = new Set();
      grow(state.population);
      settle();
    },
    /** Animate one generation. With reduced motion, jump straight to the result. */
    async play(turn: Turn, onGrown: () => void) {
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      traits = turn.state.traits;
      grow(turn.grown);
      if (!still) await animate(GROW_MS);
      born = new Set();
      onGrown();
      doom(turn.state.population);
      threat = turn.event.threat;
      if (!still) await animate(EVENT_MS);
      settle();
    },
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scheme.removeEventListener("change", draw);
    },
  };
}
