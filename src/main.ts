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

const { url, ...props } = await openGame(new URL(location.href));
history.replaceState(null, "", url);
mount(App, { target: document.querySelector("#app")!, props });
