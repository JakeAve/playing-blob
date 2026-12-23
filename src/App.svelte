<script lang="ts">
  import { tick, untrack } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { drawOcean, drawPortrait } from "./draw";
  import History from "./History.svelte";
  import Icon from "./Icon.svelte";
  import PauseMenu from "./PauseMenu.svelte";
  import Sheet, { type Stop } from "./Sheet.svelte";
  import { speakers, type Sound } from "./sound";
  import {
    HEIGHT,
    WIDTH,
    fullAt,
    kindOf,
    newWorld,
    offersFor,
    orderChange,
    radiusOf,
    resize,
    sizeFor,
    step,
    type Blob,
    type Body,
    type World,
  } from "./sim";
  import { viewOf } from "./view";
  import { HINTS, and, caption, hintsDue } from "./words";

  const STEP = 1 / 30;
  const SPEEDS = [1, 3];
  const number = new Intl.NumberFormat("en");
  const SOUND_OFF = "playing-blob-sound-off";
  const sounds = speakers();

  /** On a phone the ocean fills the screen, and everything else floats over it. */
  const PHONE = "(width < 48rem) or (height < 30rem)";
  const phone = new MediaQuery(PHONE);
  /** How many species fit in the panel's one row before it is opened. */
  const ROW = 6;
  const oceanSize = (across: number, down: number) =>
    phone.current ? sizeFor(across, down) : { width: WIDTH, height: HEIGHT };

  // The world changes every frame, so it stays a plain object. The panel reads
  // this snapshot, taken a few times a second.
  let world = newWorld(Math.random, oceanSize(innerWidth, innerHeight));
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
  let menu = $state(false);
  let panel = $state<Stop>("low");
  /** How much of the screen the open panel covers, in pixels. */
  let cover = $state(0);
  /** The population so far, as a line for the button that opens History. */
  let trend = $state("");
  const calm = new MediaQuery("(prefers-reduced-motion: reduce)");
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
    if (nowDue > due && nowDue > read) {
      hear("hint");
      if (panel === "hidden") panel = "low";
    }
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
    trend = sparkline();
    if (before && !population) {
      hear("over");
      panel = "low";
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
    panel = "open";
  }

  function tapOcean(event: MouseEvent) {
    const box = ocean.getBoundingClientRect();
    const { scale, toOcean } = viewOf(box.width, box.height, world);
    const { x, y } = toOcean({ x: event.clientX - box.left, y: event.clientY - box.top });
    let best: Blob | undefined;
    // At least a fingertip wide, however small the ocean is drawn.
    let reach = Math.max(36, 24 / scale);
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
      panel = "open";
    } else {
      chosen = null;
      if (panel === "open") panel = "low";
    }
  }

  function change(next: Body) {
    if (!chosen || chosen.waiting) return;
    orderChange(world, chosen.id, next);
    hear("tap");
    panel = "low";
    snapshot();
  }

  /** At most a couple dozen points, however long the game has been going. */
  function sparkline() {
    const { history } = world;
    const top = history.reduce((best, census) => Math.max(best, census.total), 1);
    const last = Math.min(24, history.length) - 1;
    const points = Array.from({ length: last + 1 }, (_, i) => {
      const along = last ? i / last : 0;
      const { total } = history[Math.round(along * (history.length - 1))]!;
      return `${(along * 44 + 1).toFixed(1)} ${(18 - (total / top) * 16).toFixed(1)}`;
    });
    return `M${points.join("L")}`;
  }

  function pause() {
    paused = menu = true;
  }

  function play() {
    paused = menu = false;
  }

  function changeSpeed() {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!;
  }

  function restart() {
    world = newWorld(Math.random, oceanSize(ocean.clientWidth, ocean.clientHeight));
    paused = calm.current;
    menu = false;
    panel = "low";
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
    let lift = 0;
    /** Lifts the ocean just enough that the open panel doesn't cover the chosen blob. */
    const liftFor = (elapsed: number) => {
      const blob = phone.current && panel === "open" && world.blobs.find((b) => b.id === chosen?.id);
      let want = 0;
      if (blob) {
        const { scale, toScreen } = viewOf(canvas.clientWidth, canvas.clientHeight, world);
        const bottom = toScreen(blob).y + (radiusOf(blob) + 30) * scale;
        want = Math.max(0, Math.min(cover, bottom - (canvas.clientHeight - cover)));
      }
      lift += (want - lift) * (calm.current ? 1 : Math.min(1, elapsed * 9));
      canvas.style.translate = Math.abs(lift) < 0.5 ? "" : `0 ${-lift}px`;
    };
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
      liftFor(elapsed);
      drawOcean(canvas, world, chosen?.id ?? null);
      frame = requestAnimationFrame(loop);
    };
    const observer = new ResizeObserver(() => {
      if (!canvas.clientWidth || !canvas.clientHeight) return;
      resize(world, oceanSize(canvas.clientWidth, canvas.clientHeight));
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

{#snippet hintBox()}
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
{/snippet}

{#snippet over()}
  <section>
    <h2>Your blobs died out</h2>
    <p class="muted">You had {number.format(most)} alive at your peak.</p>
    <button type="button" class="again" bind:this={restartButton} onclick={restart}>Start a new ocean</button>
  </section>
{/snippet}

{#snippet species(shown: typeof kinds)}
  <section aria-labelledby="kinds">
    <h2 id="kinds" class={{ "sr-only": phone.current }}>Your species</h2>
    <div class="row species">
      {#each shown as kind (kind.key)}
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
{/snippet}

{#snippet evolve()}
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
      <div class="row offers">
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
{/snippet}

<main class={{ phone: phone.current, paused: paused && !menu }}>
  <header>
    <h1 class="sr-only">Playing Blob</h1>
    {#if phone.current}
      <button
        type="button"
        class="glass count"
        aria-label="{number.format(population)} alive. History"
        onclick={() => (reading = world)}
      >
        <strong>{number.format(population)}</strong>
        <svg viewBox="0 0 46 20" aria-hidden="true"><path d={trend} /></svg>
      </button>
      <div class="controls">
        <button type="button" class="glass" aria-label="Sound" aria-pressed={!muted} onclick={toggleSound}>
          <Icon name={muted ? "mute" : "sound"} />
        </button>
        <button type="button" class={["glass", { lit: paused }]} aria-label={paused ? "Play" : "Pause"} onclick={paused ? play : pause}>
          <Icon name={paused ? "play" : "pause"} />
        </button>
        <button type="button" class={["glass", { lit: speed !== 1 }]} aria-label="Fast" aria-pressed={speed !== 1} onclick={changeSpeed}>
          <Icon name="fast" />
        </button>
      </div>
    {:else}
      <p><strong class="population">{number.format(population)}</strong> alive</p>
      <p class="muted">Most so far: {number.format(most)}</p>
      <div class="controls">
        <button type="button" onclick={() => (reading = world)}>History</button>
        <button type="button" onclick={() => (paused = !paused)}>{paused ? "Play" : "Pause"}</button>
        <button type="button" aria-pressed={speed !== 1} onclick={changeSpeed}>Fast</button>
        <button type="button" aria-pressed={!muted} onclick={toggleSound}>Sound</button>
      </div>
    {/if}
  </header>

  <div class="ocean">
    <!-- Takes the focus when a button that had it goes away. The same blobs are buttons in the panel. -->
    <div class="viewport" role="region" aria-label="The ocean" tabindex="-1" bind:this={viewport}>
      <canvas {@attach live} onclick={tapOcean}></canvas>
    </div>
    {#if !phone.current}{@render hintBox()}{/if}
  </div>

  {#if phone.current}
    <Sheet bind:stop={panel} bind:height={cover}>
      {#snippet low()}
        {#if population}
          {@render hintBox()}
          {@render species(panel === "open" ? kinds : kinds.slice(0, ROW))}
        {:else}
          {@render over()}
        {/if}
      {/snippet}
      {#snippet rest()}
        {#if population}{@render evolve()}{/if}
      {/snippet}
    </Sheet>
    {#if paused && !menu}
      <button type="button" class="notice" onclick={pause}><Icon name="pause" />Paused</button>
    {/if}
  {:else}
    <div class="panel">
      {#if population}
        {@render species(kinds)}
        {@render evolve()}
      {:else}
        {@render over()}
      {/if}
    </div>
  {/if}
</main>

{#if menu && phone.current}
  <PauseMenu
    {population}
    sound={!muted}
    onsound={toggleSound}
    onplay={play}
    onhistory={() => (reading = world)}
    onrestart={restart}
    onclose={() => (menu = false)}
  />
{/if}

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
    display: grid;
    align-content: center;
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
    inline-size: min(100%, (100dvh - var(--size-chrome)) * 20 / 9);
    aspect-ratio: 20 / 9;
    margin-inline: auto;
    cursor: pointer;
  }
  .panel {
    display: grid;
    /* Room for all four offers. */
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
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
  /* Touch screens leave the last thing tapped hovering. */
  @media (hover: hover) {
    button:hover {
      border-color: var(--color-accent);
    }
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

  /* On a phone: the ocean fills the screen, and the rest floats over it. */
  .phone {
    position: relative;
    display: block;
    overflow: hidden;
    background: var(--color-water-deep);
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    overscroll-behavior: none;
    touch-action: manipulation;
  }
  .phone > .ocean,
  .phone .viewport > canvas {
    position: absolute;
    inset: 0;
    display: block;
    inline-size: 100%;
    block-size: 100%;
    aspect-ratio: auto;
  }
  .phone > header {
    position: absolute;
    z-index: 1;
    inset-block-start: var(--edge-top);
    inset-inline: var(--edge-side);
    flex-wrap: nowrap;
    padding: 0;
    /* Only the buttons are in the way of a tap on the water. */
    pointer-events: none;
  }
  .phone > header button {
    pointer-events: auto;
  }
  .glass,
  .notice {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border-radius: var(--radius-full);
  }
  .glass,
  .glass[aria-pressed="true"]:not(.lit) {
    border-color: var(--color-border);
    background: var(--color-glass);
  }
  .glass.lit,
  .notice {
    border-color: var(--color-accent);
    background: var(--color-accent);
    color: var(--color-bg);
  }
  .count {
    gap: var(--space-2);
    padding-inline: var(--space-3);
  }
  .count strong {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }
  .count svg {
    inline-size: var(--size-target);
    fill: none;
    stroke: var(--color-text-muted);
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  /* Paused, with the menu out of the way: a bright frame around everything. */
  .phone.paused::after {
    content: "";
    position: absolute;
    inset: 0;
    border: var(--space-1) solid var(--color-accent);
    border-radius: var(--radius-lg);
    pointer-events: none;
  }
  .notice {
    position: absolute;
    inset-block-start: calc(var(--edge-top) + var(--size-target) + var(--space-2));
    inset-inline: 0;
    gap: var(--space-2);
    inline-size: max-content;
    margin-inline: auto;
    padding-inline: var(--space-4);
    font-weight: var(--weight-bold);
  }
  .phone .hint {
    position: static;
    max-inline-size: none;
  }
  .phone .hint.showing {
    margin-block-end: var(--space-3);
    padding: 0;
    border: 0;
    background: none;
  }
  .phone .hint > p {
    flex: 1;
  }
  .phone h2 {
    margin: 0;
  }
  .phone .row {
    margin-block-start: var(--space-2);
    padding: 0;
    overflow: visible;
  }
  .phone .species {
    margin: 0;
    container-type: inline-size;
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
  .species > .portrait {
    justify-content: center;
  }
  .phone .species > .portrait {
    gap: 0;
    min-inline-size: 0;
    min-block-size: var(--size-chip);
    padding: 0;
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
  }
  .phone .species canvas {
    inline-size: var(--size-portrait-chip);
    block-size: var(--size-portrait-chip);
  }
  .phone .offers {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .phone .offer {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-content: start;
    gap: 0 var(--space-2);
    inline-size: auto;
    padding: var(--space-2);
  }
  .phone .offer > span {
    display: contents;
  }
  .phone .offer strong {
    align-self: center;
  }
  .phone .offer .muted {
    grid-column: 1 / -1;
  }
  .phone .offer canvas {
    inline-size: var(--size-target);
    block-size: var(--size-target);
  }
  .phone .again {
    inline-size: 100%;
    min-block-size: var(--size-chip);
    border-radius: var(--radius-full);
    border-color: var(--color-accent);
    background: var(--color-accent);
    color: var(--color-bg);
    font-weight: var(--weight-bold);
  }
  /* The narrowest phones: the count goes under the portrait. */
  @container (inline-size < 20rem) {
    .phone .species > .portrait {
      flex-direction: column;
      line-height: 1;
      padding-block-end: var(--space-1);
    }
  }
  @media (height < 30rem) {
    .phone .species {
      grid-template-columns: repeat(auto-fill, minmax(var(--size-species), 1fr));
    }
    .phone .offers {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .notice {
      inset-block-start: var(--edge-top);
    }
  }
  @media (width < 45rem) and (height < 30rem) {
    .phone .offer canvas {
      inline-size: var(--size-portrait-chip);
      block-size: var(--size-portrait-chip);
    }
  }
</style>
