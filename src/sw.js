// Keeps a copy of the game, so it opens without a connection. `main.ts` only starts it in a
// built game.
//
// The build (vite.config.ts) writes these at the top: VERSION, PAGE (the text of index.html) and
// FILES (the addresses of everything else the game loads).
/* global VERSION, PAGE, FILES */

/** What this game's caches are called. Other sites on the same address have their own. */
const CACHE = `playing-blob ${registration.scope} `;
/** How long a weak connection gets before the copy opens instead, in milliseconds. */
const PATIENCE = 3000;

addEventListener("install", (event) => {
  // Not fetched, because just after a release the server may still send the page before it.
  const page = new Response(PAGE, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  event.waitUntil(
    caches
      .open(CACHE + VERSION)
      .then((cache) => Promise.all([cache.put("./", page), cache.addAll(FILES)]))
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
  // The page comes from the server when it can, so a refresh gets the newest version. It skips the
  // browser's cache, which may hold a page whose files are gone. Every address under the game is
  // the same page, whichever ocean its `?g` asks for.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "no-cache", signal: AbortSignal.timeout(PATIENCE) })
        .then((page) => (page.status >= 500 ? Promise.reject(page) : page))
        .catch(async () => (await copy("./")) ?? fetch(request)),
    );
    return;
  }
  // The rest is named after its contents, so a copy is never out of date.
  event.respondWith(copy(request).then((found) => found ?? fetch(request)));
});
