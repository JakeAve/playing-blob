import { mount } from "svelte";
import "./styles/tokens.css";
import "./styles/base.css";
import App from "./App.svelte";
import { openGame, stopSaving } from "./session";

// A page brought back from the browser's memory may be behind its save.
addEventListener("pageshow", (event) => {
  if (!event.persisted) return;
  stopSaving();
  location.reload();
});

// Another link pasted into this tab. A reload would resume the game in `?g` instead.
addEventListener("hashchange", () => location.replace(location.pathname + location.hash));

const { url, ...props } = await openGame(new URL(location.href));
history.replaceState(null, "", url);
mount(App, { target: document.querySelector("#app")!, props });

// Lets the game be installed and opened offline. Not in development, where it would serve old code.
// It works without, so a browser that refuses is fine.
if (import.meta.env.PROD) {
  navigator.serviceWorker
    ?.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: "none" })
    .catch(() => {});
}
