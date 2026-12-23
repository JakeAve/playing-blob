import { afterAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { play } from "./play";
import { bodyOf, orderChange, resize, type World } from "./sim";
import { hasOwnOcean, openGame, saveGame, stopSaving } from "./session";
import { fromSave, toSave } from "./snapshot";

const KEY = "playing-blob-game-";
/** Methods sit on the prototype, so the keys are what was stored, like the real one. */
class FakeStorage {
  [key: string]: unknown;
  getItem(key: string) {
    return Object.hasOwn(this, key) ? this[key] : null;
  }
  setItem(key: string, value: string) {
    this[key] = value;
  }
  removeItem(key: string) {
    delete this[key];
  }
}
let storage: FakeStorage;
// Node doesn't stay awake for AbortSignal.timeout.
const awake = setInterval(() => {}, 100);
afterAll(() => clearInterval(awake));
beforeEach(() => {
  vi.unstubAllGlobals();
  storage = new FakeStorage();
  vi.stubGlobal("localStorage", storage);
});

const visit = (rest = "") => openGame(new URL(`https://blob.test/playing-blob/${rest}`));
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const stored = (id: string) => JSON.parse(storage.getItem(KEY + id) as string);
const store = (id: string, value: unknown) => storage.setItem(KEY + id, JSON.stringify(value));

// openGame holds its locks until the process ends, so every game here needs its own id.
let made = 0;
function put(played: unknown, change: (world: World) => void = () => {}) {
  const id = `test${made++}`;
  const { world } = play(1, 0);
  change(world);
  store(id, { ...toSave(world), played });
  return id;
}
const aged = (time: number) => (world: World) => {
  world.time = time;
};
const died = (world: World) => {
  world.blobs = [];
};
const friends = (world: World) => {
  world.time = world.history[0]!.time = 50;
};

test("a first visit starts a new ocean and saves nothing yet", async () => {
  expect(hasOwnOcean()).toBe(false);
  const { id, url, how, world } = await visit();
  expect(how).toBe("new");
  expect(id).toMatch(/^[a-z0-9]+$/);
  expect(url).toBe(`/playing-blob/?g=${id}`);
  expect(world.time).toBe(0);
  expect(Object.keys(storage)).toEqual([]);
});

test("a bare visit resumes the last played ocean that is alive and the player's own", async () => {
  put(1);
  const own = put(2, aged(7));
  put(3, died);
  put(4, friends);
  put("yesterday");
  store("broken", { played: 9 });
  expect(hasOwnOcean()).toBe(true);
  const game = await visit();
  expect(game).toMatchObject({ id: own, how: "resumed", url: `/playing-blob/?g=${own}` });
  expect(game.world.time).toBe(7);
});

test("only dead and friends' oceans: a bare visit starts a new one", async () => {
  put(1, died);
  put(2, friends);
  expect(hasOwnOcean()).toBe(false);
  expect((await visit()).how).toBe("new");
});

test("a bare visit while the last ocean is open elsewhere starts a new one", async () => {
  const older = put(1);
  const last = put(2);
  await visit(`?g=${last}`);
  const game = await visit();
  expect(game.how).toBe("new");
  expect([older, last]).not.toContain(game.id);
});

test("an address with a saved game resumes it, dead or a friend's, and keeps the hash", async () => {
  put(9);
  for (const change of [died, friends]) {
    const id = put(1, change);
    const rest = `?g=${id}#m=abc_-`;
    expect(await visit(rest)).toMatchObject({ id, how: "resumed", url: `/playing-blob/${rest}` });
  }
});

test("a refresh waits for the old page, and gets what it saved last", async () => {
  const id = put(1);
  const old = navigator.locks.request(KEY + id, async () => {
    await wait(100);
    const { world } = play(1, 0);
    world.time = 9;
    saveGame(id, world);
  });
  const game = await visit(`?g=${id}`);
  await old;
  expect(game).toMatchObject({ id, how: "resumed" });
  expect(game.world.time).toBe(9);
});

test("a duplicated tab copies the last save under a new id", async () => {
  const id = put(1, aged(7));
  await visit(`?g=${id}`);
  // The first tab keeps its lock after its own wait would have run out.
  await wait(600);
  const copy = await visit(`?g=${id}`);
  expect(copy.how).toBe("resumed");
  expect(copy.id).not.toBe(id);
  expect(copy.url).toBe(`/playing-blob/?g=${copy.id}`);
  expect(copy.world.time).toBe(7);
  expect(stored(copy.id).world.time).toBe(7);
});

test("an unknown game is a bare visit, unless the address holds a moment", async () => {
  const own = put(1);
  const moment = await visit("?g=nobody#m=abc");
  expect(moment.how).toBe("new");
  expect(moment.url).toBe(`/playing-blob/?g=${moment.id}#m=abc`);
  expect((await visit("#m=abc")).how).toBe("new");
  expect(await visit("?g=nobody")).toMatchObject({ id: own, how: "resumed" });
});

test("a broken or newer save is left alone and the tab gets another id", async () => {
  storage.setItem(`${KEY}broken`, "{oops");
  store("newer", { ...toSave(play(1, 0).world), v: 99 });
  const before = Object.entries(storage);
  for (const id of ["broken", "newer"]) {
    const game = await visit(`?g=${id}`);
    expect(game.how).toBe("new");
    expect(game.id).not.toBe(id);
  }
  expect(Object.entries(storage)).toEqual(before);
});

test("without locks, or with locks that fail, games still open", async () => {
  const id = put(1);
  const failing = { request: () => Promise.reject(new DOMException("No", "SecurityError")) };
  for (const locks of [undefined, failing]) {
    vi.stubGlobal("navigator", { locks });
    expect(await visit()).toMatchObject({ id, how: "resumed" });
  }
});

test("with storage blocked, the game plays unsaved", async () => {
  const blocked = () => {
    throw new DOMException("No", "SecurityError");
  };
  vi.stubGlobal("localStorage", new Proxy({}, { get: blocked, ownKeys: blocked }));
  const { how, id, world } = await visit("?g=any");
  expect(how).toBe("new");
  expect(() => saveGame(id, world)).not.toThrow();
  expect(hasOwnOcean()).toBe(false);
});

test("only a change is written: time, or a change ordered while paused", () => {
  const { world } = play(1, 0);
  const write = vi.spyOn(storage, "setItem");
  saveGame("a", world);
  saveGame("a", world);
  saveGame("a", fromSave(stored("a")));
  // A resized window moves everything, but nothing has happened.
  resize(world, { width: world.width * 2, height: world.height });
  saveGame("a", world);
  expect(write).toHaveBeenCalledTimes(1);
  orderChange(world, world.blobs[0]!.id, bodyOf("RB-T"));
  saveGame("a", world);
  expect(write).toHaveBeenCalledTimes(2);
  expect(fromSave(stored("a")).blobs[0]!.change).toEqual(bodyOf("RB-T"));
  world.time += 1;
  saveGame("a", world);
  expect(write).toHaveBeenCalledTimes(3);
  // A restarted ocean is new even though no time has passed in either.
  saveGame("b", play(1, 0).world);
  saveGame("b", play(2, 0).world);
  expect(write).toHaveBeenCalledTimes(5);
  // Another tab made room by deleting it.
  storage.removeItem(`${KEY}a`);
  saveGame("a", world);
  expect(stored("a").world.time).toBe(1);
});

test("the 20 last played are kept, and other keys are left alone", () => {
  storage.setItem("playing-blob-music", "{}");
  const undated = put(null);
  const ids = Array.from({ length: 21 }, (_, i) => put(100 - i));
  const current = ids.at(-1)!;
  saveGame(current, Object.assign(play(1, 0).world, { time: 5 }));
  const left = Object.keys(storage);
  expect(left).toHaveLength(21);
  expect(left).toContain("playing-blob-music");
  expect(left).toContain(KEY + current);
  for (const gone of [undated, ids[19]]) expect(left).not.toContain(KEY + gone);
});

test("a full disk costs the oldest other game, once", () => {
  const [newer, , old, current] = [put(9), put(2), put(3), put(1)];
  const { world } = play(1, 0);
  let room = 3;
  storage.setItem = function (key, value) {
    if (Object.keys(this).filter((k) => k.startsWith(KEY) && k !== key).length >= room)
      throw new DOMException("Full", "QuotaExceededError");
    this[key] = value;
  };
  Object.defineProperty(storage, "setItem", { enumerable: false });
  const left = () => Object.keys(storage).map((key) => key.slice(KEY.length));

  world.time = 5;
  saveGame(current, world);
  expect(left()).toEqual([newer, old, current]);
  expect(stored(current).world.time).toBe(5);

  room = 0;
  world.time = 6;
  saveGame(current, world);
  expect(left()).toEqual([newer, current]);
  expect(stored(current).world.time).toBe(5);
});

// Last, because there is no way back.
test("a page restored from the browser's memory saves nothing as it reloads", () => {
  stopSaving();
  saveGame("late", play(1, 0).world);
  expect(Object.keys(storage)).toEqual([]);
});
