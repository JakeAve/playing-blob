// Keeps a copy of the game, so it opens without a connection. `main.ts` only starts it in a
// built game.
/* global VERSION, FILES */

// VERSION and FILES. The build makes this file, in vite.config.ts.
importScripts("sw-files.js");

/** What this game's caches are called. Other sites on the same address have their own. */
const CACHE = `playing-blob ${registration.scope} `;
/** How long a weak connection gets before the copy opens instead, in milliseconds. */
const PATIENCE = 3000;

addEventListener("install", (event) => {
  // Past the browser's own cache, which may hold a page from the version before.
  const files = FILES.map((file) => new Request(file, { cache: "reload" }));
  event.waitUntil(
    caches
      .open(CACHE + VERSION)
      .then((cache) => cache.addAll(files))
      // The copy should be the version last played, or it may not be able to read newer saves.
      .then(() => skipWaiting()),
  );
});

addEventListener("activate", (event) => {
  const old = (name) => name.startsWith(CACHE) && name !== CACHE + VERSION;
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter(old).map((name) => caches.delete(name)))),
  );
});

addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const copy = async (what) => (await caches.open(CACHE + VERSION)).match(what);
  // The page comes fresh when it can, so a refresh always gets the newest version. Every address
  // under the game is the same page, whichever ocean its `?g` asks for.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { signal: AbortSignal.timeout(PATIENCE) }).catch(
        async () => (await copy("./")) ?? fetch(request),
      ),
    );
    return;
  }
  // The rest is named after its contents, so a copy is never out of date.
  event.respondWith(copy(request).then((found) => found ?? fetch(request)));
});
