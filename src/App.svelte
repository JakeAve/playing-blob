<script lang="ts">
  import { tick, untrack } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { drawOcean, drawPortrait } from "./draw";
  import History from "./History.svelte";
  import Icon from "./Icon.svelte";
  import { musicPlayer, volumeOf, type MusicSetting } from "./music";
  import PauseMenu from "./PauseMenu.svelte";
  import Sheet, { type Stop } from "./Sheet.svelte";
  import { speakers, type Sound } from "./sound";
  import {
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
  import { STEP } from "./tuning";
  import { viewOf } from "./view";
  import { HINTS, and, caption, hintsDue } from "./words";

  const SPEEDS = [1, 3];
  const number = new Intl.NumberFormat("en");
  const SOUND_OFF = "playing-blob-sound-off";
  const sounds = speakers();
  const MUSIC = "playing-blob-music";
  /** What the top bar's button silenced, so it can bring it back. */
  const HUSHED = "playing-blob-hushed";
  const music = musicPlayer();

  /** How many species fit in the panel's one row before it is opened. */
  const ROW = 6;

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
  let menu = $state(false);
  let panel = $state<Stop>("low");
  /** How much of the screen the open panel covers, in pixels. */
  let cover = $state(0);
  let coverWidth = $state(0);
  /** The population so far, as a line for the button that opens History. */
  let trend = $state("");
  const calm = new MediaQuery("(prefers-reduced-motion: reduce)");
  let ocean: HTMLCanvasElement;
  let viewport: HTMLDivElement;
  let restartButton = $state<HTMLButtonElement>();

  let muted = $state(savedMute());

  let musicSetting = $state.raw(savedMusic());
  untrack(() => music.setVolume(volumeOf(musicSetting)));
  const audible = $derived(!muted || musicSetting.on);

  function save(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Remembered until the page closes.
    }
  }

  function savedMusic(): MusicSetting {
    try {
      const { on, level } = JSON.parse(localStorage.getItem(MUSIC) ?? "null") ?? {};
      return { on: on === true, level: [1, 2, 3, 4].includes(level) ? level : 3 };
    } catch {
      return { on: false, level: 3 };
    }
  }

  function setMusic(next: MusicSetting) {
    musicSetting = next;
    save(MUSIC, JSON.stringify(next));
    music.setVolume(volumeOf(next));
  }

  function savedMute() {
    try {
      return localStorage.getItem(SOUND_OFF) === "true";
    } catch {
      return false;
    }
  }

  function setEffects(on: boolean) {
    muted = !on;
    save(SOUND_OFF, String(muted));
    wake();
  }

  // What was silenced is only good until something else changes the sound.
  function forgetHushed() {
    try {
      localStorage.removeItem(HUSHED);
    } catch {
      // Nothing was saved.
    }
  }

  /** Effects and music together: silences both, then brings back whichever were on. */
  function toggleSound() {
    if (audible) {
      save(HUSHED, JSON.stringify({ effects: !muted, music: musicSetting.on }));
      setEffects(false);
      setMusic({ ...musicSetting, on: false });
      return;
    }
    let had = { effects: true, music: false };
    try {
      had = JSON.parse(localStorage.getItem(HUSHED) ?? "null") ?? had;
    } catch {
      // Just the effects, then.
    }
    forgetHushed();
    setEffects(had.effects);
    setMusic({ ...musicSetting, on: had.music });
  }

  function hear(sound: Sound) {
    if (!muted) sounds.add(sound);
  }

  // Browsers only allow sound once the player has tapped or pressed a key.
  function wake() {
    if (!muted) sounds.wake();
    music.wake();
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
    music.follow(world);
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
    viewport.focus();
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
    world = newWorld(Math.random, world);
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
      const blob = panel === "open" && world.blobs.find((b) => b.id === chosen?.id);
      let want = 0;
      if (blob) {
        const { scale, toScreen } = viewOf(canvas.clientWidth, canvas.clientHeight, world);
        const { x, y } = toScreen(blob);
        const room = (radiusOf(blob) + 30) * scale;
        const bottom = y + room;
        // On a wide screen the panel only covers the middle.
        const behind = Math.abs(x - canvas.clientWidth / 2) < coverWidth / 2 + room;
        if (behind) want = Math.max(0, Math.min(cover, bottom - (canvas.clientHeight - cover)));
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
      resize(world, sizeFor(canvas.clientWidth, canvas.clientHeight));
      const density = Math.min(2, devicePixelRatio);
      canvas.width = Math.round(canvas.clientWidth * density);
      canvas.height = Math.round(canvas.clientHeight * density);
      // Resizing wipes the canvas, and this frame has already been drawn.
      drawOcean(canvas, world, chosen?.id ?? null);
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

<main class={{ paused: paused && !menu }}>
  <header>
    <h1 class="sr-only">Playing Blob</h1>
    <button
      type="button"
      class="glass count"
      aria-label="{number.format(population)} alive. History"
      title="History"
      onclick={() => (reading = world)}
    >
      <strong>{number.format(population)}</strong>
      <svg viewBox="0 0 46 20" aria-hidden="true"><path d={trend} /></svg>
    </button>
    <div class="controls">
      <button
        type="button"
        class="glass"
        aria-label="Sound"
        title={audible ? "Sound off" : "Sound on"}
        aria-pressed={audible}
        onclick={toggleSound}
      >
        <Icon name={audible ? "sound" : "mute"} />
      </button>
      <button
        type="button"
        class={["glass", { lit: paused }]}
        aria-label={paused ? "Play" : "Pause"}
        title={paused ? "Play" : "Pause"}
        onclick={paused ? play : pause}
      >
        <Icon name={paused ? "play" : "pause"} />
      </button>
      <button
        type="button"
        class={["glass", { lit: speed !== 1 }]}
        aria-label="Fast"
        title="Fast"
        aria-pressed={speed !== 1}
        onclick={changeSpeed}
      >
        <Icon name="fast" />
      </button>
    </div>
  </header>

  <!-- Takes the focus when a button that had it goes away. The same blobs are buttons in the panel. -->
  <div class="viewport" role="region" aria-label="The ocean" tabindex="-1" bind:this={viewport}>
    <canvas {@attach live} onclick={tapOcean}></canvas>
  </div>

  <!-- Out here because nothing in a lowered panel is read out. -->
  <p class="sr-only" role="status">{population ? hint : ""}</p>
  <p class="sr-only" role="status">
    {lost ? "That species died out. " : ""}{arrival ? "New food is drifting in." : ""}
  </p>

  <Sheet bind:stop={panel} bind:height={cover} bind:width={coverWidth}>
    {#snippet low()}
      {#if population}
        <div class={["hint", hint && population && "showing"]}>
    <p>{population ? hint : ""}</p>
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
        <section aria-labelledby="kinds">
    <h2 id="kinds" class="sr-only">Your species</h2>
    <div class="species">
      {#each panel === "open" ? kinds : kinds.slice(0, ROW) as kind (kind.key)}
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
      {:else}
        <section>
    <h2>Your blobs died out</h2>
    <p class="muted">You had {number.format(most)} alive at your peak.</p>
    <button type="button" class="again" bind:this={restartButton} onclick={restart}>Start a new ocean</button>
  </section>
      {/if}
    {/snippet}
    {#snippet rest()}
      {#if population}
        <section aria-labelledby="change">
    <h2 id="change">{!chosen ? "Evolve" : chosen.waiting ? "Will change when it's full" : "Evolve this blob into"}</h2>
    <p>
      {lost ? "That species died out. " : ""}{arrival ? "New food is drifting in." : ""}
    </p>
    {#if !chosen}
      <p class="muted">Tap a blob to evolve it. When it's full, it will split in two as a new species.</p>
    {:else if chosen.waiting}
      <div class="waiting" role="img" aria-label={describe(chosen.waiting)}><canvas {@attach portrait(chosen.waiting)}></canvas></div>
    {:else if !offers.length}
      <p class="muted">Nothing to evolve into yet. Let your blobs grow.</p>
    {:else}
      <div class="offers">
        <!-- The body part comes last, and is the one to notice, so show it first. -->
        {#each offers.toReversed().map((body) => ({ body, ...caption(chosen!.body, body) })) as offer (kindOf(offer.body))}
          <button type="button" onclick={() => change(offer.body)}>
            <canvas {@attach portrait(offer.body)}></canvas>
            <span><strong>{offer.title}</strong><span class="muted">{offer.detail}</span></span>
          </button>
        {/each}
      </div>
    {/if}
  </section>
      {/if}
    {/snippet}
  </Sheet>
  {#if paused && !menu}
    <button type="button" class="notice" onclick={pause}><Icon name="pause" />Paused</button>
  {/if}
</main>

{#if menu}
  <PauseMenu
    {population}
    sound={!muted}
    onsound={() => {
      forgetHushed();
      setEffects(muted);
    }}
    music={musicSetting}
    onmusic={(next) => {
      forgetHushed();
      setMusic(next);
    }}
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
  /* The ocean fills the window, and the rest floats over it. */
  main {
    position: relative;
    overflow: hidden;
    block-size: 100dvh;
    background: var(--color-water-deep);
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    overscroll-behavior: none;
    touch-action: manipulation;
  }
  .viewport,
  .viewport > canvas {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
  }
  .viewport > canvas {
    cursor: pointer;
  }
  /* Paused, with the menu out of the way: a bright frame around everything. */
  .paused::after {
    content: "";
    position: absolute;
    inset: 0;
    border: var(--space-1) solid var(--color-accent);
    border-radius: var(--radius-lg);
    pointer-events: none;
  }
  h1,
  h2,
  p {
    margin: 0;
  }
  h2 {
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
  button[aria-pressed="true"] {
    border-color: var(--color-accent);
    background: var(--color-pressed);
  }
  button:focus-visible,
  .viewport:focus-visible {
    outline: var(--focus-width) solid var(--color-accent);
    outline-offset: calc(-1 * var(--focus-width));
  }

  header {
    position: absolute;
    z-index: 1;
    inset-block-start: var(--edge-top);
    inset-inline: var(--edge-side);
    display: flex;
    justify-content: space-between;
    /* Only the buttons are in the way of a tap on the water. */
    pointer-events: none;
  }
  header button {
    pointer-events: auto;
  }
  .controls {
    display: flex;
    gap: var(--space-2);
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
  .notice,
  .again {
    border-color: var(--color-accent);
    background: var(--color-accent);
    color: var(--color-bg);
  }
  .lit:focus-visible,
  .notice:focus-visible,
  .again:focus-visible {
    outline-color: var(--color-text-muted);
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

  .hint {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }
  .hint.showing {
    margin-block-end: var(--space-3);
  }
  .hint > p {
    flex: 1;
  }
  .hint > button {
    flex: none;
  }
  .species,
  .offers {
    display: grid;
    gap: var(--space-2);
  }
  .species {
    container-type: inline-size;
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }
  .species > button {
    display: flex;
    align-items: center;
    justify-content: center;
    min-inline-size: 0;
    min-block-size: var(--size-chip);
    padding: 0;
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
  }
  .species canvas {
    inline-size: var(--size-portrait-chip);
    block-size: var(--size-portrait-chip);
  }
  /* The narrowest phones: the count goes under the portrait. */
  @container (inline-size < 20rem) {
    .species > button {
      flex-direction: column;
      line-height: 1;
      padding-block-end: var(--space-1);
    }
  }
  .offers {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-block-start: var(--space-2);
  }
  .offers > button {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-content: start;
    gap: 0 var(--space-2);
    padding: var(--space-2);
    font-size: var(--text-sm);
    line-height: var(--leading-tight);
    text-align: start;
  }
  .offers > button > span {
    display: contents;
  }
  .offers strong {
    align-self: center;
  }
  .offers .muted {
    grid-column: 1 / -1;
  }
  .offers canvas,
  .waiting canvas {
    inline-size: var(--size-target);
    block-size: var(--size-target);
  }
  .waiting {
    margin-block-start: var(--space-2);
  }
  .again {
    inline-size: 100%;
    min-block-size: var(--size-chip);
    margin-block-start: var(--space-3);
    border-radius: var(--radius-full);
    font-weight: var(--weight-bold);
  }

  /* Touch screens leave the last thing tapped hovering. */
  @media (hover: hover) {
    button:hover,
    .glass:hover {
      border-color: var(--color-accent);
    }
  }
  @media (width >= 35rem) {
    .species {
      grid-template-columns: repeat(auto-fill, minmax(var(--size-species), 1fr));
    }
    .offers {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
    .notice {
      inset-block-start: var(--edge-top);
    }
  }
  @media (35rem <= width < 45rem) {
    .offers canvas {
      inline-size: var(--size-portrait-chip);
      block-size: var(--size-portrait-chip);
    }
  }
</style>
