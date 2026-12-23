<script lang="ts" module>
  /** Hidden leaves only the handle, low shows the first part, open shows both. */
  export type Stop = "hidden" | "low" | "open";
  const STOPS: Stop[] = ["open", "low", "hidden"];
</script>

<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    stop = $bindable(),
    height = $bindable(0),
    width = $bindable(0),
    low,
    rest,
  }: { stop: Stop; height?: number; width?: number; low: Snippet; rest: Snippet } = $props();

  /** The strip left showing when hidden, and how far a finger may wander in a tap, in pixels. */
  const STRIP = 24;
  const SLOP = 6;
  /** A flick carries on for this many milliseconds at the speed it left the finger. */
  const FLICK = 160;

  let lowHeight = $state(0);
  let foot = $state(0);
  let restHeight = $state(0);
  let restRoom = $state(0);
  /** On a very short screen the choices need scrolling, so there a finger scrolls, not drags. */
  const long = $derived(restHeight > restRoom);
  /** How much of it shows while a finger is moving it. Null when nobody is. */
  let drag = $state<number | null>(null);
  /** Off until the sheet has been measured, or it would slide into place as the game opens. */
  let ready = $state(false);

  /** How much of it shows at each stop. What is out of sight can change height without moving it. */
  const showing = $derived<Record<Stop, number>>({
    open: height,
    low: lowHeight + foot,
    hidden: Math.max(STRIP, foot + STRIP / 2),
  });
  const y = $derived(drag ?? showing[stop]);

  let from: { at: number; y: number; id: number } | null = null;
  /** The last two places the finger was, to tell how fast it was going. */
  let trail: { at: number; time: number }[] = [];
  let moved = false;

  function press(event: PointerEvent) {
    if (!event.isPrimary || event.button) return;
    from = { at: event.clientY, y: showing[stop], id: event.pointerId };
    trail = [{ at: event.clientY, time: event.timeStamp }];
    moved = false;
  }

  function move(event: PointerEvent) {
    if (event.pointerId !== from?.id) return;
    const by = event.clientY - from.at;
    moved ||= Math.abs(by) > SLOP;
    if (!moved) return;
    trail = [trail.at(-1)!, { at: event.clientY, time: event.timeStamp }];
    drag = Math.max(showing.hidden, Math.min(height, from.y - by));
  }

  function release(event: PointerEvent) {
    if (event.pointerId !== from?.id) return;
    from = null;
    if (drag === null) return;
    // The click that ends a drag comes before this. Later ones are real.
    setTimeout(() => (moved = false));
    const [a, b] = [trail[0]!, trail.at(-1)!];
    // A finger that has come to rest isn't flicking.
    const resting = event.timeStamp - b.time > 80;
    const speed = resting ? 0 : (b.at - a.at) / Math.max(1, b.time - a.time);
    const aim = drag - speed * FLICK;
    stop = STOPS.reduce((best, s) => (Math.abs(showing[s] - aim) < Math.abs(showing[best] - aim) ? s : best));
    drag = null;
  }

  /** The browser took the touch over to scroll, so it was never a drag. */
  function cancel(event: PointerEvent) {
    if (event.pointerId !== from?.id) return;
    from = drag = null;
    moved = false;
  }

  /** The end of a drag isn't a tap on whatever it started on. */
  function swallow(event: MouseEvent) {
    if (!moved) return;
    event.stopPropagation();
    event.preventDefault();
  }

  const settle = () => {
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => (ready = true))));
    return () => cancelAnimationFrame(frame);
  };
</script>

<!-- The whole window, because a quick flick leaves the panel behind. -->
<svelte:window
  onpointermove={move}
  onpointerup={release}
  onpointercancel={cancel}
  onclickcapture={swallow}
/>

<!-- Dragging is a shortcut: the handle is a button that does the same. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  data-stop={stop}
  class={["sheet", { ready: ready && drag === null, dragging: drag !== null }]}
  style:--showing="{y}px"
  bind:offsetHeight={height}
  bind:offsetWidth={width}
  onpointerdown={press}
  {@attach settle}
>
  <div class="low" bind:offsetHeight={lowHeight}>
    <button
      type="button"
      class="handle"
      aria-label={{ hidden: "Show your species", low: "Show how to evolve", open: "Hide the panel" }[stop]}
      onclick={() => (stop = STOPS.at(STOPS.indexOf(stop) - 1)!)}
    ></button>
    <div inert={stop === "hidden"}>{@render low()}</div>
  </div>
  <div class={["rest", { long }]} bind:clientHeight={restRoom} inert={stop !== "open"}>
    <div bind:offsetHeight={restHeight}>{@render rest()}</div></div>
  <div class="foot" bind:offsetHeight={foot}></div>
</div>

<style>
  .sheet {
    position: absolute;
    inset-block-start: 100%;
    inset-inline: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    inline-size: 100%;
    max-block-size: calc(100% - var(--edge-top) - var(--size-target));
    margin-inline: auto;
    border: var(--border-width) solid var(--color-border);
    border-block-end: 0;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    background: var(--color-panel);
    translate: 0 calc(-1 * var(--showing));
    touch-action: none;
  }
  /* More of the same below, for the moment it takes to catch up when it gets shorter. */
  .sheet::after {
    content: "";
    position: absolute;
    inset: 100% 0 auto;
    block-size: 100%;
    background: inherit;
  }
  .low {
    position: relative;
    flex: none;
    padding: var(--space-5) var(--space-3) 0;
  }
  /* A fingertip tall, though only the bar shows. It reaches a little way over the water. */
  .handle {
    position: absolute;
    inset-inline: 0;
    inset-block-start: calc(-1 * var(--space-4));
    block-size: var(--size-target);
    inline-size: 100%;
    padding: 0;
    border: 0;
    background: none;
    cursor: grab;
  }
  .handle::after {
    content: "";
    position: absolute;
    inset-block-start: calc(var(--space-4) + var(--space-2));
    inset-inline-start: calc(50% - var(--space-6) / 2);
    inline-size: var(--space-6);
    block-size: var(--space-1);
    border-radius: var(--radius-full);
    background: var(--color-text-muted);
  }
  .handle:focus-visible {
    outline: none;
  }
  .handle:focus-visible::after {
    outline: var(--focus-width) solid var(--color-accent);
    outline-offset: var(--focus-width);
  }
  .rest {
    min-block-size: 0;
    overflow: hidden auto;
    overscroll-behavior: contain;
    margin-block-start: var(--space-3);
    padding: 0 var(--space-3);
    /* Said again, because a scroller doesn't take this from what's around it. */
    touch-action: none;
  }
  .long {
    touch-action: pan-y;
  }
  .rest,
  .low > div {
    transition: opacity var(--duration-fast) var(--ease-out);
  }
  /* Otherwise their first few pixels peek over the bottom of the screen. */
  .sheet:not(.dragging, [data-stop="open"]) > .rest,
  .sheet[data-stop="hidden"]:not(.dragging) > .low > div {
    opacity: 0;
  }
  .foot {
    flex: none;
    block-size: var(--edge-bottom);
  }
  .ready {
    transition:
      translate var(--duration-base) var(--ease-out),
      inline-size var(--duration-base) var(--ease-out);
  }
  @media (width >= 35rem) {
    .sheet {
      inline-size: var(--size-panel);
    }
    /* Open, it's as wide as the choices need. Otherwise it keeps out of the way. */
    .sheet:not([data-stop="open"]) {
      inline-size: min(var(--size-panel), var(--size-panel-low));
    }
    /* Keeps its open width while the sheet is narrow, so its height, and the stops, hold still. */
    .rest > div {
      inline-size: calc(var(--size-panel) - 2 * var(--space-3) - 2 * var(--border-width));
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .ready {
      transition: none;
    }
  }
</style>
