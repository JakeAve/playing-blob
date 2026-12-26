import { living, type Body, type Census, type World } from "./sim";

/** One for each step of the opening, in the order the ocean brings them. */
export const HINTS = [
  "Blobs eat food that matches their color and the shape of their receptor. A full blob splits in two.",
  "A new shape! Your blobs can't eat it yet. Tap a blob to change it.",
  "Spiky food is poison! Your blobs will eat it unless they have cilia.",
  "A new color! A blob can have more than one color. With two, it can grow a second receptor.",
  "A predator! It only eats blobs that share one of its colors.",
];

/** The hint for a step of the opening. Someone who has finished the tutorial knows the basics. */
export function hintFor(due: number, taught: boolean): string | undefined {
  if (taught && due === 1) return undefined;
  if (taught && due === 2) return "A new shape! Tap a blob to evolve it.";
  return HINTS[due - 1];
}

/** The tutorial, one step at a time. */
export const LESSONS = [
  {
    title: "These are your blobs",
    text: "They swim and eat on their own. You decide how they evolve.",
  },
  {
    title: "Food has to match twice",
    text: "A blob eats food that matches its color and the shape of its receptor.",
  },
  { title: "Full blobs split", text: "A full blob splits in two. An empty one starves." },
  {
    title: "New food!",
    text: "Your blobs can't eat red squares yet. Tap a blob to evolve it.",
  },
  { title: "Pick a change", text: "Every change has a cost." },
  {
    title: "A new species!",
    text: "When your blob got full, it split into two that eat squares. If one food runs out, the other species can live on.",
  },
];

/** What the sender of a link can say with it. A link holds the number, so add only at the end. */
export const NOTES = ["Can you save them?", "Look at this!"];

/** How many of the hints this ocean has given cause for. */
export const hintsDue = ({ menu, metPoison, metPredator }: World) =>
  1 + Number(menu.length > 1) + Number(metPoison) + Number(menu.length > 2) + Number(metPredator);

const list = new Intl.ListFormat("en-US");
const and = (items: string[]) => list.format(items);

const number = new Intl.NumberFormat("en");

/** How long an ocean has been going, like 7:42. */
export const clock = (time: number) =>
  `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, "0")}`;

/** How full an ocean is. "Species" is the same for one and for many. */
export const tally = (blobs: number, species: number) =>
  `${number.format(blobs)} ${blobs === 1 ? "blob" : "blobs"}, ${number.format(species)} species`;

/** What someone opening a link is about to take over. */
export const sizeUp = (world: World) =>
  `${tally(world.blobs.length, living(world).length)}.${world.predators.length ? " Predators are here." : ""}`;

/** How long the blobs lasted, in seconds. Not from the ocean's clock, which outlives them. */
export function timeKept(history: Census[]): number {
  const start = history[0]!.time;
  return (history.findLast(({ total }) => total > 0)?.time ?? start) - start;
}

/** What a body looks like, for those who can't see it. */
export function describe({ colors, sockets, tails, aware, wary, splitting }: Body) {
  return [
    `${and(colors)} body`,
    `${and(sockets)} ${sockets.length === 1 ? "receptor" : "receptors"}`,
    ...(tails ? [tails === 1 ? "one flagellum" : `${tails} flagella`] : []),
    ...(aware ? ["eyespots"] : []),
    ...(wary ? ["cilia"] : []),
    ...(splitting ? [splitting === "vacuole" ? "a vacuole" : splitting] : []),
  ].join(", ");
}

export type Caption = { title: string; detail: string };

/** What a body one mutation away gains and what it costs. */
export function caption(from: Body, to: Body): Caption {
  if (to.tails > from.tails) {
    // Tails only save a blob that can see what it is swimming from.
    const escape = to.tails === 1 ? "Still slower than predators." : "Outswims predators.";
    const gain =
      to.tails === 1
        ? "A tail that burns energy for speed."
        : "Much faster, but burns more energy.";
    return {
      title: to.tails === 1 ? "Flagellum" : "Two flagella",
      detail: `${gain} ${to.aware ? escape : "Needs eyespots to flee."}`,
    };
  }
  if (to.tails < from.tails)
    return {
      title: to.tails ? "Back to one flagellum" : "No flagellum",
      detail: "Slower, but burns less energy.",
    };
  if (to.aware !== from.aware)
    return to.aware
      ? { title: "Eyespots", detail: "Spots far food and predators, but can't eat while fleeing." }
      : { title: "No eyespots", detail: "Misses predators and far food, but never stops to flee." };
  if (to.wary !== from.wary)
    return to.wary
      ? { title: "Cilia", detail: "Tiny hairs that sense poison, but burn more energy near it." }
      : { title: "No cilia", detail: "Eats poison again, but burns less energy." };

  if (to.splitting !== from.splitting) {
    if (to.splitting === "budding")
      return { title: "Budding", detail: "Splits sooner, but new blobs starve faster." };
    if (to.splitting === "vacuole")
      return { title: "Vacuole", detail: "Stores food to outlast hunger, but splits later." };
    return from.splitting === "budding"
      ? { title: "No budding", detail: "New blobs last longer, but it splits later." }
      : { title: "No vacuole", detail: "Splits sooner, but stores less food." };
  }

  const added = <T>(more: T[], fewer: T[]) => more.find((trait) => !fewer.includes(trait));
  const color = added(to.colors, from.colors);
  const shape = added(to.sockets, from.sockets);
  const lost =
    added(from.colors, to.colors) ??
    (added(from.sockets, to.sockets) && `${added(from.sockets, to.sockets)}s`);
  // Names the whole food, since a new color is no use without a socket to match.
  const food = `${color ?? and(to.colors)} ${and((shape ? [shape] : to.sockets).map((s) => `${s}s`))}`;
  if (!color && !shape)
    return { title: `Stops eating ${lost}`, detail: "Needs less food to live." };
  if (lost) return { title: `Eats ${food}`, detail: `No longer eats ${lost}.` };
  return { title: `Also eats ${food}`, detail: "Needs more food to live." };
}

/** The countdown to a new set of offers, if one is coming. */
export const newOptions = (seconds: number) =>
  Number.isFinite(seconds) ? `New options in ${Math.max(1, Math.ceil(seconds))}s` : "";
