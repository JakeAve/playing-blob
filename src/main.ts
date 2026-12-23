import { mount } from "svelte";
import "./styles/tokens.css";
import "./styles/base.css";
import App from "./App.svelte";
import { openGame } from "./session";

// A page brought back from the browser's memory may be behind its save.
addEventListener("pageshow", (event) => event.persisted && location.reload());

const { url, ...props } = await openGame(new URL(location.href));
history.replaceState(null, "", url);
mount(App, { target: document.querySelector("#app")!, props });
