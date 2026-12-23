// Which game this tab plays, and keeping it saved. Each game has its own key, and the tab
// playing it holds a lock of the same name, so two tabs never save over each other.

import { forget, keys, load, save } from "./save";
import { newWorld, type World } from "./sim";
import { fromLink, fromSave, toSave, type Saved } from "./snapshot";

const GAME = "playing-blob-game-";
const MOST_GAMES = 20;
/** How long to wait for a lock, in milliseconds: a refreshed page may not have let go yet. */
const PATIENCE = 500;

/** Null if there is no such game, or it can't be read. */
function read(id: string): World | null {
  try {
    return fromSave(load(GAME + id));
  } catch {
    return null;
  }
}

/** The ids of all saved games, longest unplayed first. Ones that don't say when come before those. */
function byPlayed(): string[] {
  return keys(GAME)
    .map((key) => {
      const played = (load(key) as Partial<Saved> | null)?.played;
      return { id: key.slice(GAME.length), played: Number.isFinite(played) ? played! : 0 };
    })
    .sort((a, b) => a.played - b.played)
    .map(({ id }) => id);
}

/** Taken over from someone else: its history starts partway. */
export const isFriends = ({ history }: World) => history[0]!.time > 0;

/** The last played ocean that is alive and wasn't taken over from someone else. */
function lastOwn(): string | undefined {
  return byPlayed().findLast((id) => {
    const world = read(id);
    return world?.blobs.length && !isFriends(world);
  });
}

export const hasOwnOcean = () => lastOwn() !== undefined;

const MOMENT = "#m=";
export const hasMoment = (hash: string) => hash.startsWith(MOMENT);
/** The moment in a share link's hash, or null if it can't be read. */
export const momentIn = (hash: string) => fromLink(hash.slice(MOMENT.length)).catch(() => null);

/** Holds a game until the page closes. False if another tab has it. */
function hold(id: string): Promise<boolean> {
  // Browsers leave locks out on plain http.
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((resolve) => {
    navigator.locks
      .request(GAME + id, { signal: AbortSignal.timeout(PATIENCE) }, () => {
        resolve(true);
        return new Promise(() => {}); // Settling would let go of the lock.
      })
      .catch(({ name }: Error) => resolve(name !== "TimeoutError" && name !== "AbortError"));
  });
}

/** Not crypto.randomUUID, which needs https. */
const newId = () => Math.random().toString(36).slice(2);

export async function openGame(url: URL): Promise<{
  world: World;
  id: string;
  url: string;
  how: "new" | "resumed" | "shared" | "bad-link";
  note: number | null;
}> {
  let asked = url.searchParams.get("g");
  if (asked !== null && !read(asked)) asked = null;
  let { hash } = url;
  let bad = false;
  const open = (
    id: string,
    world: World,
    how: "new" | "resumed" | "shared",
    note: number | null = null,
  ) => ({
    world,
    id,
    url: `${url.pathname}?g=${id}${hash}`,
    how: bad ? ("bad-link" as const) : how,
    note,
  });
  if (asked === null && hasMoment(hash)) {
    const moment = await momentIn(hash);
    if (moment) {
      const id = newId();
      await hold(id);
      return open(id, moment.world, "shared", moment.note);
    }
    bad = true;
    hash = "";
  }
  const found = asked ?? lastOwn();
  let copy: World | null = null;
  if (found !== undefined) {
    const free = await hold(found);
    // Read after the wait, because the page that had it may have just saved.
    const world = read(found);
    if (free && world) return open(found, world, "resumed");
    if (asked !== null) copy = world;
  }
  const id = newId();
  await hold(id);
  // Now, so that an idle copy never counts as played later than the game it came from.
  if (copy) saveGame(id, copy);
  return open(id, copy ?? newWorld(Math.random), copy ? "resumed" : "new");
}

/**
 * What differs when there is something new to save. A paused player can still order changes, and a
 * restart keeps the time at zero but not the headings. Not places: a resized window moves those.
 */
const progress = ({ world: { time, blobs } }: Saved) =>
  JSON.stringify([time, blobs.map(([, , heading, , , change]) => [heading, change])]);

let retired = false;
/** For a page that is about to reload: what it holds may be older than what is saved. */
export const stopSaving = () => (retired = true);

export function saveGame(id: string, world: World) {
  if (retired) return;
  const next = toSave(world);
  // Compared with what is stored, so a game that another tab evicted is written again.
  const stored = load(GAME + id) as Saved | null;
  if (stored && progress(stored) === progress(next)) return;
  // The player's own ocean is never the one to go, however many friends' games are newer.
  const others = () => {
    const own = lastOwn();
    return byPlayed().filter((other) => other !== id && other !== own);
  };
  if (!save(GAME + id, next)) {
    const [oldest] = others();
    if (oldest === undefined) return;
    forget(GAME + oldest);
    save(GAME + id, next);
  }
  // Counted first, because sorting reads every save.
  const extra = keys(GAME).length - MOST_GAMES;
  if (extra > 0) for (const other of others().slice(0, extra)) forget(GAME + other);
}
