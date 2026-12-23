<script lang="ts">
  import { tick, untrack } from "svelte";
  import { drawOcean, drawPortrait } from "./draw";
  import History from "./History.svelte";
  import { speakers, type Sound } from "./sound";
  import {
    HEIGHT,
    WIDTH,
    fullAt,
    kindOf,
    newWorld,
    offersFor,
    orderChange,
    step,
    type Blob,
    type Body,
    type World,
  } from "./sim";
  import { HINTS, and, caption, hintsDue } from "./words";

  const STEP = 1 / 30;
  const SPEEDS = [1, 3];
  const number = new Intl.NumberFormat("en");
  const SOUND_OFF = "playing-blob-sound-off";
  const sounds = speakers();

  // The world changes every frame, so it stays a plain object. The panel reads
  // this snapshot, taken a few times a second.
  let world = newWorld(Math.random);
  let kinds = $state.raw<{ key: string; body: Body; count: number }[]>([]);
  let population = $state(0);
  let most = $state(0);
  let offers = $state.raw<Body[]>([]);
  let chosen = $state.raw<{ id: number; body: Body; waiting: Body | null } | null>(null);

  /** Hints are for a first game, so how many have been read outlives the page. */
  const HINTS_READ = "playing-blob-hints-read";
  let read = $state(savedRead());
  let due = $state(1);
  const hint = $derived(due > read ? HINTS[due - 1] : undefined);

  /** A new food has just turned up. */
  let arrival = $state(false);
  /** The kind being watched has just died out. */
  let lost = $state(false);

  // Everything here moves, so people who prefer less motion start paused.
  let paused = $state(matchMedia("(prefers-reduced-motion: reduce)").matches);
  let speed = $state(1);
  /** The ocean whose history is on show. It holds still meanwhile. */
  let reading = $state.raw<World | null>(null);
  let ocean: HTMLCanvasElement;
  let viewport: HTMLDivElement;
  let restartButton = $state<HTMLButtonElement>();

  let muted = $state(savedMute());

  function savedMute() {
    try {
      return localStorage.getItem(SOUND_OFF) === "true";
    } catch {
      return false;
    }
  }

  function toggleSound() {
    muted = !muted;
    try {
      localStorage.setItem(SOUND_OFF, String(muted));
    } catch {
      // Remembered until the page closes.
    }
    wake();
  }

  function hear(sound: Sound) {
    if (!muted) sounds.add(sound);
  }

  // Browsers only allow sound once the player has tapped or pressed a key.
  function wake() {
    if (!muted) sounds.wake();
  }

  // Browsers that block storage throw here. The hints then just come back next time.
  function savedRead() {
    try {
      return Number(localStorage.getItem(HINTS_READ)) || 0;
    } catch {
      return 0;
    }
  }

  function markRead(count: number) {
    if (count <= read) return;
    read = count;
    try {
      localStorage.setItem(HINTS_READ, String(count));
    } catch {
      // Remembered until the page closes.
    }
  }

  function snapshot() {
    const nowDue = hintsDue(world);
    if (nowDue > due && nowDue > read) hear("hint");
    due = nowDue;
    // A new hint takes the place of the one before it.
    markRead(due - 1);
    const found = new Map<string, { key: string; body: Body; count: number }>();
    for (const { body } of world.blobs) {
      const key = kindOf(body);
      const kind = found.get(key);
      if (kind) kind.count++;
      else found.set(key, { key, body, count: 1 });
    }
    kinds = [...found.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
    arrival = world.menu.length > 1 && world.time - world.menuChanged < 15;
    const before = population;
    population = world.blobs.length;
    most = Math.max(most, population);
    if (before && !population) {
      hear("over");
      void tick().then(() => restartButton?.focus());
    }

    if (!chosen) return;
    const current = world.blobs.find((blob) => blob.id === chosen!.id);
    // If the chosen one dies, stay with its kind.
    const next = current ?? fullest(kindOf(chosen.body));
    if (next) show(next);
    else {
      chosen = null;
      lost = true;
      if (world.blobs.length) hear("lost");
    }
  }

  function fullest(key: string): Blob | undefined {
    const free = world.blobs.filter((blob) => kindOf(blob.body) === key);
    return free.sort(
      (a, b) =>
        Number(!!a.change) - Number(!!b.change) ||
        b.energy / fullAt(b.body) - a.energy / fullAt(a.body),
    )[0];
  }

  function show(blob: Blob) {
    lost = false;
    chosen = { id: blob.id, body: blob.body, waiting: blob.change };
    offers = offersFor(world, blob.body);
  }

  function chooseKind(key: string) {
    const blob = fullest(key);
    if (!blob) return;
    hear("tap");
    show(blob);
    const x = (blob.x / WIDTH) * viewport.scrollWidth;
    if (x < viewport.scrollLeft || x > viewport.scrollLeft + viewport.clientWidth)
      viewport.scrollLeft = x - viewport.clientWidth / 2;
  }

  function tapOcean(event: MouseEvent) {
    const box = ocean.getBoundingClientRect();
    const scale = HEIGHT / box.height;
    const x = (event.clientX - box.left) * scale;
    const y = (event.clientY - box.top) * scale;
    let best: Blob | undefined;
    // At least a fingertip wide, however small the ocean is drawn.
    let reach = Math.max(36, 24 * scale);
    for (const blob of world.blobs) {
      const distance = Math.hypot(blob.x - x, blob.y - y);
      if (distance < reach) {
        best = blob;
        reach = distance;
      }
    }
    if (best) {
      hear("tap");
      show(best);
    } else chosen = null;
  }

  function change(next: Body) {
    if (!chosen || chosen.waiting) return;
    orderChange(world, chosen.id, next);
    hear("tap");
    snapshot();
  }

  function restart() {
    world = newWorld(Math.random);
    chosen = null;
    lost = false;
    population = most = 0;
    snapshot();
    viewport.focus();
  }

  function live(canvas: HTMLCanvasElement) {
    ocean = canvas;
    // Untracked: otherwise every snapshot would tear this down and set it up again.
    untrack(snapshot);
    let frame = 0;
    let last = performance.now();
    let owed = 0;
    let sinceSnapshot = 0;
    const loop = (now: number) => {
      // Capped, so returning to a background tab doesn't fast-forward the ocean.
      const elapsed = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!paused && !reading) owed += elapsed * speed;
      for (; owed >= STEP; owed -= STEP) {
        step(world, STEP);
        for (const cue of world.cues) hear(cue);
      }
      sounds.flush();
      sinceSnapshot += elapsed;
      if (sinceSnapshot > 0.25) {
        sinceSnapshot = 0;
        snapshot();
      }
      drawOcean(canvas, world, chosen?.id ?? null);
      frame = requestAnimationFrame(loop);
    };
    const observer = new ResizeObserver(() => {
      const density = Math.min(2, devicePixelRatio);
      canvas.width = Math.round(canvas.clientWidth * density);
      canvas.height = Math.round(canvas.clientHeight * density);
    });
    observer.observe(canvas);
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }

  const portrait = (body: Body) => (canvas: HTMLCanvasElement) => drawPortrait(canvas, body);

  /** What it looks like, for those who can't see the portrait. */
  function describe({ colors, sockets, tails, aware, wary }: Body) {
    return [
      `${and(colors)} body`,
      `${and(sockets)} ${sockets.length === 1 ? "receptor" : "receptors"}`,
      ...(tails ? [tails === 1 ? "one flagellum" : `${tails} flagella`] : []),
      ...(aware ? ["eyespots"] : []),
      ...(wary ? ["cilia"] : []),
    ].join(", ");
  }
</script>

<svelte:window onpointerup={wake} onkeydown={wake} />

<main>
  <header>
    <h1 class="sr-only">Playing Blob</h1>
    <p><strong class="population">{number.format(population)}</strong> alive</p>
    <p class="muted">Most so far: {number.format(most)}</p>
    <div class="controls">
      <button type="button" onclick={() => (reading = world)}>History</button>
      <button type="button" onclick={() => (paused = !paused)}>{paused ? "Play" : "Pause"}</button>
      <button
        type="button"
        aria-pressed={speed !== 1}
        onclick={() => (speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!)}
      >
        Fast
      </button>
      <button type="button" aria-pressed={!muted} onclick={toggleSound}>Sound</button>
    </div>
  </header>

  <div class="ocean">
    <!-- Focusable so it can be scrolled by keyboard; the same blobs are buttons in the panel below. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="viewport" role="region" aria-label="The ocean" tabindex="0" bind:this={viewport}>
      <canvas {@attach live} onclick={tapOcean}></canvas>
    </div>
    <div class={["hint", hint && population && "showing"]}>
      <p role="status">{population ? hint : ""}</p>
      {#if hint && population}
        <button
          type="button"
          onclick={() => {
            markRead(due);
            viewport.focus();
          }}>Got it</button
        >
      {/if}
    </div>
  </div>

  <div class="panel">
    {#if !population}
      <section>
        <h2>Your blobs died out</h2>
        <p class="muted">You had {number.format(most)} alive at your peak.</p>
        <button type="button" bind:this={restartButton} onclick={restart}>Start a new ocean</button>
      </section>
    {:else}
      <section aria-labelledby="kinds">
        <h2 id="kinds">Your species</h2>
        <div class="row">
          {#each kinds as kind (kind.key)}
            <button
              type="button"
              class="portrait"
              aria-pressed={!!chosen && kindOf(chosen.body) === kind.key}
              aria-label="{describe(kind.body)}: {kind.count} alive"
              onclick={() => chooseKind(kind.key)}
            >
              <canvas {@attach portrait(kind.body)}></canvas>
              <span>{number.format(kind.count)}</span>
            </button>
          {/each}
        </div>
      </section>

      <section aria-labelledby="change">
        <h2 id="change">{!chosen ? "Evolve" : chosen.waiting ? "Will change when it's full" : "Evolve this blob into"}</h2>
        <p role="status">
          {lost ? "That species died out. " : ""}{arrival ? "New food is drifting in." : ""}
        </p>
        {#if !chosen}
          <p class="muted">Tap a blob to evolve it. When it's full, it will split in two as a new species.</p>
        {:else if chosen.waiting}
          <div class="row">
            <div class="portrait" role="img" aria-label={describe(chosen.waiting)}>
              <canvas {@attach portrait(chosen.waiting)}></canvas>
            </div>
          </div>
        {:else if !offers.length}
          <p class="muted">Nothing to evolve into yet. Let your blobs grow.</p>
        {:else}
          <div class="row">
            <!-- The body part comes last, and is the one to notice, so show it first. -->
            {#each offers.toReversed().map((body) => ({ body, ...caption(chosen!.body, body) })) as offer (kindOf(offer.body))}
              <button type="button" class="portrait offer" onclick={() => change(offer.body)}>
                <canvas {@attach portrait(offer.body)}></canvas>
                <span><strong>{offer.title}</strong><span class="muted">{offer.detail}</span></span>
              </button>
            {/each}
          </div>
        {/if}
      </section>
    {/if}
  </div>
</main>

{#if reading}
  <History world={reading} onclose={() => (reading = null)} />
{/if}

<style>
  :global(body) {
    margin: 0;
    background: var(--color-bg);
    color: var(--color-text);
    font-family: var(--font-sans);
    line-height: var(--leading-normal);
  }
  main {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    block-size: 100dvh;
  }
  h1,
  h2,
  p {
    margin: 0;
  }
  h2 {
    margin-block-end: var(--space-2);
    font-size: var(--text-base);
    line-height: var(--leading-tight);
  }
  .muted {
    color: var(--color-text-muted);
  }
  .sr-only {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-1) var(--space-4);
    padding: var(--space-2) var(--space-4);
  }
  .population {
    font-size: var(--text-2xl);
    font-weight: var(--weight-bold);
    line-height: var(--leading-tight);
    font-variant-numeric: tabular-nums;
  }
  .controls {
    display: flex;
    gap: var(--space-2);
    margin-inline-start: auto;
  }
  .ocean {
    position: relative;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  }
  .viewport {
    overflow: auto hidden;
  }
  .hint {
    position: absolute;
    inset-block-start: var(--space-3);
    inset-inline: var(--space-3);
    display: flex;
    align-items: center;
    gap: var(--space-3);
    max-inline-size: max-content;
    margin-inline: auto;
  }
  .hint.showing {
    padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
  }
  .hint > button {
    flex: none;
  }
  .viewport > canvas {
    display: block;
    block-size: 100%;
    aspect-ratio: 20 / 9;
    margin-inline: auto;
    cursor: pointer;
  }
  .panel {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-3) var(--space-6);
    align-content: start;
    block-size: var(--size-panel);
    overflow-y: auto;
    padding: var(--space-3) var(--space-4);
  }
  .row {
    display: flex;
    gap: var(--space-2);
    overflow-x: auto;
    /* Room for the focus ring inside the scroller. */
    padding: var(--space-1);
  }
  button {
    min-block-size: var(--size-target);
    min-inline-size: var(--size-target);
    padding: var(--space-1) var(--space-4);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: inherit;
    font: inherit;
    cursor: pointer;
    transition: border-color var(--duration-fast) var(--ease-out);
  }
  button:hover {
    border-color: var(--color-accent);
  }
  button[aria-pressed="true"] {
    border-color: var(--color-accent);
    background: var(--color-pressed);
  }
  button:focus-visible,
  .viewport:focus-visible {
    outline: var(--focus-width) solid var(--color-accent);
    outline-offset: calc(-1 * var(--focus-width));
  }
  .portrait {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-2);
    font-variant-numeric: tabular-nums;
  }
  .portrait canvas {
    inline-size: var(--size-portrait);
    block-size: var(--size-portrait);
  }
  .offer {
    inline-size: var(--size-offer);
    font-size: var(--text-sm);
    line-height: var(--leading-tight);
    text-align: start;
  }
  .offer canvas {
    flex: none;
  }
  .offer span > * {
    display: block;
  }
  section > button {
    margin-block-start: var(--space-3);
  }
  @media (min-width: 48rem) {
    .panel {
      /* Room for all four offers. */
      grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
    }
    .viewport {
      display: grid;
      align-content: center;
    }
    /* Wide screens show the whole ocean, so it never needs to scroll. */
    .viewport > canvas {
      block-size: auto;
      inline-size: min(100%, (100dvh - var(--size-chrome)) * 20 / 9);
    }
  }
</style>
