// For `vp check`, which can't read .svelte files; svelte-check uses the real component types.
declare module "*.svelte" {
  import type { Component } from "svelte";
  const component: Component;
  export default component;
}
