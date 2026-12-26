<script lang="ts">
  import { tick, untrack } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import Arrive from "./Arrive.svelte";
  import DiedOut from "./DiedOut.svelte";
  import { drawOcean } from "./draw";
  import Evolve from "./Evolve.svelte";
  import Hint from "./Hint.svelte";
  import History from "./History.svelte";
  import Icon from "./Icon.svelte";
  import Lineage from "./Lineage.svelte";
  import { mixer } from "./mixer.svelte";
  import PauseMenu from "./PauseMenu.svelte";
  import { load, save } from "./save";
  import { hasMoment, hasOwnOcean, isFriends, momentIn, saveGame } from "./session";
  import Share from "./Share.svelte";
  import Sheet, { type Stop } from "./Sheet.svelte";
  import {
    fullest,
    kindOf,
    living,
    newWorld,
    offersFor,
    offersLeft,
    orderChange,
    radiusOf,
    resize,
    sizeFor,
    step,
    type Blob,
    type Body,
    type Living,
    type World,
  } from "./sim";
  import Species from "./Species.svelte";
  import TopBar from "./TopBar.svelte";
  import { trendOf } from "./trend";
  import Tutorial from "./Tutorial.svelte";
  import { STEP } from "./tuning";
  import { blobAt, viewOf } from "./view";
  import { hintFor, hintsDue, newOptions, timeKept } from "./words";

  const SPEEDS = [1, 3];
  /** How long a new food is news, in seconds. */
  const NEWS = 15;
  /** How often the game is saved, in milliseconds. */
  const SAVE_EVERY = 5000;
  const sound = mixer();

  // The world changes every frame, so it stays a plain object. The panel reads
  // this snapshot, taken a few times a second.
  let {
    world: opened,
    id,
    how,
    note,
  }: {
    world: World;
    id: string;
    how: "new" | "resumed" | "shared" | "bad-link";
    note: number | null;
  } = $props();
  let world = untrack(() => opened);
  const friends = untrack(() => isFriends(opened));
  const own = friends && hasOwnOcean() ? "Back to my ocean" : "Start my own ocean";
  /** A friend's ocean that nobody has taken over yet. It holds still, unsaved. */
  let arriving = $state(untrack(() => how === "shared"));
  /** The address still has the moment this ocean started from. */
  let again = $state(hasMoment(location.hash));
  let species = $state.raw<Living[]>([]);
  let population = $state(0);
  let most = $state(0);
  /** How long the blobs have been kept going, in seconds. */
  let kept = $state(0);
  let spawns = $state(0);
  let offers = $state.raw<Body[]>([]);
  let countdown = $state("");
  let chosen = $state.raw<
    (Pick<Blob, "id" | "body" | "generation" | "line"> & { waiting: Body | null }) | null
  >(null);

  /** Hints are for a first game, so how many have been read outlives the page. */
  const HINTS_READ = "playing-blob-hints-read";
  let read = $state(Number(load(HINTS_READ)) || 0);
  let due = $state(1);
  /** Whether the tutorial has been finished or skipped. Absent means neither. */
  const TUTORIAL = "playing-blob-tutorial";
  const tutored = load(TUTORIAL);
  let taught = $state(tutored === "finished");
  /**
   * The tutorial is up. The ocean holds still. It opens by itself only on a first visit, even one
   * that was reloaded half way through.
   */
  let learning = $state(
    untrack(
      () => (how === "new" || how === "resumed") && opened.time === 0 && !tutored && !read,
    ),
  );
  /** Opened by the player, not by itself. */
  let replay = $state(false);
  /** The message about a link that didn't work is up, and no hint counts as read under it. */
  let badLink = $state(untrack(() => how === "bad-link"));
  // Late, because screen readers skip what was there from the start.
  let announce = $state(false);
  setTimeout(() => (announce = true), 500);
  const hint = $derived.by(() => {
    if (badLink) return announce ? "That link didn't work, so this is your own ocean." : undefined;
    return !friends && population && due > read ? hintFor(due, taught) : undefined;
  });

  /** A new food has just turned up. */
  let arrival = $state(false);
  /** The kind being watched has just died out. */
  let lost = $state(false);
  const news = $derived(
    `${lost ? "That species died out. " : ""}${arrival ? "New food is drifting in." : ""}`,
  );

  // Everything here moves, so people who prefer less motion start paused. So does an ocean
  // already under way, unless nothing in it is left to hold still for.
  let paused = $state(
    untrack(
      () =>
        opened.blobs.length > 0 &&
        (((how === "resumed" || how === "bad-link") && opened.time > 0) ||
          matchMedia("(prefers-reduced-motion: reduce)").matches),
    ),
  );
  let speed = $state(1);
  /** The ocean whose history is on show. It holds still meanwhile. */
  let reading = $state.raw<World | null>(null);
  /** The ocean being shared. It holds still too. */
  let sharing = $state.raw<World | null>(null);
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

  function markRead(count: number) {
    if (badLink || count <= read) return;
    read = count;
    save(HINTS_READ, count);
  }

  function snapshot() {
    sound.follow(world);
    // The hints are for the player's own first game.
    if (!friends) {
      const nowDue = hintsDue(world);
      if (nowDue > due && nowDue > read) {
        sound.hear("hint");
        if (panel === "hidden") panel = "low";
      }
      due = nowDue;
      // A new hint takes the place of the one before it.
      markRead(due - 1);
    }
    species = living(world);
    arrival = world.menu.length > 1 && world.time - world.menuChanged < NEWS;
    const before = population;
    population = world.blobs.length;
    most = world.history.reduce((best, census) => Math.max(best, census.total), 0);
    kept = timeKept(world.history);
    spawns = world.spawns;
    trend = trendOf(world.history);
    if (before && !population) {
      sound.hear("over");
      panel = "low";
    }

    if (!chosen) return;
    const current = world.blobs.find((blob) => blob.id === chosen!.id);
    // If the chosen one dies, stay with its kind.
    const next = current ?? fullest(world, kindOf(chosen.body));
    if (next) show(next);
    else {
      chosen = null;
      lost = true;
      if (world.blobs.length) sound.hear("lost");
    }
  }

  function show(blob: Blob) {
    lost = false;
    const { id, body, generation, line, change: waiting } = blob;
    chosen = { id, body, generation, line, waiting };
    // Waiting blobs show no cards, and a lowered panel shows none either.
    offers = waiting ? [] : offersFor(world, body, panel === "open");
    // In real seconds, so it counts true at any speed.
    countdown = newOptions(offersLeft(world, body) / speed);
  }

  function chooseSpecies(id: string) {
    const blob = fullest(world, id);
    if (!blob) return;
    sound.hear("tap");
    panel = "open";
    show(blob);
  }

  function tapOcean(event: MouseEvent) {
    const box = ocean.getBoundingClientRect();
    const tap = { x: event.clientX - box.left, y: event.clientY - box.top };
    const best = blobAt(world, box.width, box.height, tap);
    if (best) {
      sound.hear("tap");
      panel = "open";
      show(best);
    } else {
      chosen = null;
      if (panel === "open") panel = "low";
    }
  }

  function change(next: Body) {
    if (!chosen || chosen.waiting) return;
    orderChange(world, chosen.id, next);
    sound.hear("tap");
    panel = "low";
    snapshot();
    viewport.focus();
  }

  function learn() {
    replay = learning = true;
  }

  function learned(finished: boolean) {
    learning = false;
    if (finished && menu) play();
    if (taught) return;
    taught = finished;
    save(TUTORIAL, finished ? "finished" : "skipped");
  }

  function pause() {
    paused = menu = true;
  }

  function play() {
    paused = menu = false;
  }

  function changeSpeed() {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!;
    snapshot();
  }

  const keep = () => {
    if (!arriving) saveGame(id, world);
  };

  async function takeOver() {
    arriving = false;
    play();
    await tick();
    viewport.focus();
  }

  const goOwn = () => location.assign(location.pathname);

  /** Swaps in another ocean under the same save. */
  function begin(next: World) {
    // The ocean on show already has the canvas's shape.
    resize(next, world);
    world = next;
    keep();
    paused = calm.current;
    menu = false;
    panel = "low";
    chosen = null;
    lost = false;
    population = 0;
    snapshot();
    viewport.focus();
  }

  function restart() {
    history.replaceState(null, "", location.pathname + location.search);
    begin(newWorld(Math.random, world));
  }

  /** Reads the friend's moment again, for something to do with it. */
  async function reopen(use: (moment: World) => void) {
    const moment = await momentIn(location.hash);
    if (moment) use(moment.world);
    else again = false;
  }

  function live(canvas: HTMLCanvasElement) {
    ocean = canvas;
    // Untracked: otherwise every snapshot would tear this down and set it up again.
    untrack(snapshot);
    let frame = 0;
    let last = performance.now();
    let owed = 0;
    let sinceSnapshot = 0;
    let saved = last;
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
      if (!paused && !arriving && !reading && !sharing && !learning) owed += elapsed * speed;
      for (; owed >= STEP; owed -= STEP) {
        step(world, STEP);
        for (const cue of world.cues) sound.hear(cue);
      }
      sound.flush();
      sinceSnapshot += elapsed;
      if (sinceSnapshot > 0.25) {
        sinceSnapshot = 0;
        snapshot();
      }
      if (now - saved >= SAVE_EVERY) {
        saved = now;
        keep();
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
</script>

<svelte:window onpointerup={sound.wake} onkeydown={sound.wake} onpagehide={keep} />
<svelte:document onvisibilitychange={() => document.hidden && keep()} />

<main class={{ paused: paused && !menu && !arriving }} inert={arriving}>
  {#if !arriving}
    <TopBar
      {population}
      {trend}
      audible={sound.audible}
      {paused}
      fast={speed !== 1}
      help={!taught}
      onhelp={learn}
      onhistory={() => (reading = world)}
      onsound={sound.toggleAll}
      onpause={paused ? play : pause}
      onfast={changeSpeed}
    />
  {/if}

  <!-- Takes the focus when a button that had it goes away. The same blobs are buttons in the panel. -->
  <div class="viewport" role="region" aria-label="The ocean" tabindex="-1" bind:this={viewport}>
    <canvas {@attach live} onclick={tapOcean}></canvas>
  </div>

  <!-- Out here because nothing in a lowered panel is read out. -->
  <p class="sr-only" role="status">{hint}</p>
  <p class="sr-only" role="status">{news}</p>

  {#if !arriving}
    <Sheet bind:stop={panel} bind:height={cover} bind:width={coverWidth}>
      {#snippet low()}
        {#if population}
          <Hint
            {hint}
            onread={() => {
              if (badLink) badLink = false;
              else markRead(due);
              viewport.focus();
            }}
          />
          {#if paused && !menu}
            <button type="button" class="button accent share" onclick={() => (sharing = world)}>
              <Icon name="send" />Share this moment
            </button>
          {/if}
          <Species
            {species}
            all={panel === "open"}
            chosen={chosen ? kindOf(chosen.body) : undefined}
            onchoose={chooseSpecies}
          />
        {:else}
          <DiedOut
            {most}
            {kept}
            {spawns}
            onrestart={restart}
            friend={friends
              ? {
                  own,
                  onown: goOwn,
                  again,
                  onretry: () => reopen(begin),
                  onsend: () => reopen((moment) => (sharing = moment)),
                }
              : undefined}
          />
        {/if}
      {/snippet}
      {#snippet rest()}
        {#if population}
          {#if chosen}
            <Lineage generation={chosen.generation} line={chosen.line} />
          {/if}
          <Evolve
            from={chosen?.body}
            waiting={chosen?.waiting}
            {offers}
            {countdown}
            {news}
            onchange={change}
          />
        {/if}
      {/snippet}
    </Sheet>
    {#if paused && !menu}
      <button type="button" class="button accent notice" onclick={pause}><Icon name="pause" />Paused</button>
    {/if}
  {/if}
</main>

{#if arriving}
  <Arrive world={opened} {note} {own} onplay={takeOver} onown={goOwn} />
{/if}

{#if menu}
  <PauseMenu
    {population}
    sound={sound.effects}
    onsound={sound.toggleEffects}
    music={sound.music}
    onmusic={sound.changeMusic}
    onplay={play}
    onhelp={learn}
    onshare={() => (sharing = world)}
    onhistory={() => (reading = world)}
    onrestart={restart}
    own={friends ? own : undefined}
    onown={goOwn}
    onclose={() => (menu = false)}
  />
{/if}

{#if learning}
  <Tutorial {replay} hear={sound.hear} ondone={learned} />
{/if}

{#if reading}
  <History world={reading} onclose={() => (reading = null)} />
{/if}

{#if sharing}
  <Share world={sharing} onclose={() => (sharing = null)} />
{/if}

<style>
  /* The ocean fills the window, and the rest floats over it. */
  main {
    position: relative;
    overflow: clip;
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
  .viewport:focus-visible {
    outline: var(--focus-width) solid var(--color-accent);
    outline-offset: calc(-1 * var(--focus-width));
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
  .notice {
    position: absolute;
    inset-block-start: calc(var(--edge-top) + var(--size-target) + var(--space-2));
    inset-inline: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    inline-size: max-content;
    margin-inline: auto;
    padding: 0 var(--space-4);
    border-radius: var(--radius-full);
    font-weight: var(--weight-bold);
  }
  .share {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    inline-size: 100%;
    min-block-size: var(--size-chip);
    margin-block-end: var(--space-3);
    border-radius: var(--radius-full);
    font-weight: var(--weight-bold);
  }
  @media (width >= 35rem) {
    .notice {
      inset-block-start: var(--edge-top);
    }
  }
</style>
