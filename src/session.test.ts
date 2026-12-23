import { afterAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { play } from "./play";
import { bodyOf, orderChange, resize, type World } from "./sim";
import { hasOwnOcean, openGame, saveGame, stopSaving } from "./session";
import { fromLink, fromSave, toLink, toSave } from "./snapshot";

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

test("an unknown game with no moment is a bare visit", async () => {
  const own = put(1);
  expect(await visit("?g=nobody")).toMatchObject({ id: own, how: "resumed", note: null });
});

const link = (time = 7, note: number | null = 1) =>
  toLink(Object.assign(play(1, 0).world, { time }), note);

test("a share link opens its moment, over an own ocean, and saves nothing yet", async () => {
  put(1);
  const before = Object.keys(storage);
  const hash = `#m=${await link()}`;
  for (const rest of [hash, `?g=nobody${hash}`]) {
    const game = await visit(rest);
    expect(game).toMatchObject({ how: "shared", note: 1 });
    expect(game.url).toBe(`/playing-blob/?g=${game.id}${hash}`);
    expect(game.world.time).toBe(7);
  }
  expect(Object.keys(storage)).toEqual(before);
});

test("refreshing a share link gives the moment before playing, and progress after", async () => {
  const hash = `#m=${await link()}`;
  const first = await visit(hash);
  // A refresh before playing: the address names a game that was never saved.
  const again = await visit(first.url.slice("/playing-blob/".length));
  expect(again).toMatchObject({ how: "shared" });
  expect(again.world.time).toBe(7);

  again.world.time = 30;
  saveGame(again.id, again.world);
  // A new id, because this process still holds the lock a closed page would have let go.
  store("played", stored(again.id));
  const refreshed = await visit(`?g=played${hash}`);
  expect(refreshed).toMatchObject({ id: "played", how: "resumed", note: null });
  expect(refreshed.url).toBe(`/playing-blob/?g=played${hash}`);
  expect(refreshed.world.time).toBe(30);

  // The same link from a chat.
  const fresh = await visit(hash);
  expect(fresh).toMatchObject({ how: "shared" });
  expect(fresh.id).not.toBe(again.id);
  expect(fresh.world.time).toBe(7);
});

test("a friend's ocean from its very start is never taken for one's own", async () => {
  const { id, world } = await visit(`#m=${await link(0, null)}`);
  saveGame(id, world);
  expect(stored(id).history[0][0]).toBe(0.01);
  expect(fromSave(stored(id)).history[0]!.time).toBe(0.01);
  expect(hasOwnOcean()).toBe(false);
});

test("a bad, cut off or too new link is a bare visit that drops the hash", async () => {
  const good = await link();
  await expect(fromLink(good)).resolves.toBeDefined();
  // Version 2, deflated.
  const tooNew = "q1YqU7Iy0lHKyy9JVbLKK83J0VFKyslPKlayio7VUUrLz0-BsAqKUlMSS_KLwBK1AA";
  for (const hash of ["#m=abc", "#m=", `#m=${good.slice(0, -20)}`, `#m=${tooNew}`]) {
    storage = new FakeStorage();
    vi.stubGlobal("localStorage", storage);
    const none = await visit(hash);
    expect(none).toMatchObject({ how: "bad-link", note: null, world: { time: 0 } });
    expect(none.url).toBe(`/playing-blob/?g=${none.id}`);
    const own = put(1);
    expect(await visit(`?g=nobody${hash}`)).toMatchObject({
      id: own,
      how: "bad-link",
      url: `/playing-blob/?g=${own}`,
    });
  }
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

/** A friend's ocean that has been played a little since it was stored. */
function played() {
  const { world } = play(1, 0);
  friends(world);
  world.time += 5;
  return world;
}

test("newer games from friends never push out the player's own ocean", () => {
  const older = put(1);
  const own = put(2);
  const theirs = Array.from({ length: 20 }, (_, i) => put(10 + i, friends));
  saveGame(theirs.at(-1)!, played());
  expect(Object.keys(storage)).toContain(KEY + own);
  expect(Object.keys(storage)).not.toContain(KEY + older);

  // And with room for only one more, a friend's game goes.
  storage = new FakeStorage();
  vi.stubGlobal("localStorage", storage);
  const mine = put(1);
  const [gone, current] = [put(2, friends), put(3, friends)];
  storage.setItem = function (key, value) {
    if (Object.keys(this).filter((k) => k !== key).length >= 2)
      throw new DOMException("Full", "QuotaExceededError");
    this[key] = value;
  };
  Object.defineProperty(storage, "setItem", { enumerable: false });
  saveGame(current, played());
  expect(Object.keys(storage)).toEqual([KEY + mine, KEY + current]);
  expect(Object.keys(storage)).not.toContain(KEY + gone);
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
