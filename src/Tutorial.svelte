<script lang="ts">
  import { MediaQuery } from "svelte/reactivity";
  import { drawMeal, drawOcean, drawPortrait } from "./draw";
  import Evolve from "./Evolve.svelte";
  import Icon from "./Icon.svelte";
  import { practice, practiceStep, refit } from "./practice";
  import {
    fullest,
    living,
    offersFor,
    orderChange,
    type Blob,
    type Body,
    type Cue,
    type Living,
    type World,
  } from "./sim";
  import Species from "./Species.svelte";
  import { STEP } from "./tuning";
  import { blobAt } from "./view";
  import { LESSONS } from "./words";

  let {
    replay,
    hear,
    ondone,
  }: {
    /** The player asked for it, so there is a game to go back to. */
    replay: boolean;
    hear: (sound: Cue | "tap") => void;
    /** Whether they got to the end. */
    ondone: (finished: boolean) => void;
  } = $props();

  /** The lessons, by their place in LESSONS. */
  const [BLOBS, MATCH, SPLIT, TAP, PICK, NEW] = [0, 1, 2, 3, 4, 5];
  const PLAIN: Body = {
    colors: ["red"],
    sockets: ["triangle"],
    tails: 0,
    aware: false,
    wary: false,
    splitting: null,
  };

  const calm = new MediaQuery("(prefers-reduced-motion: reduce)");
  let at = $state(BLOBS);
  /** The blob that was tapped, and what it is changing into. */
  let chosen = $state.raw<Blob | null>(null);
  let waiting = $state.raw<Body | null>(null);
  let offers = $state.raw<Body[]>([]);
  let species = $state.raw<Living[]>([]);
  const lesson = $derived(LESSONS[at]!);
  const picture = $derived(at === MATCH || at === SPLIT);

  // Changes every frame, so it stays a plain object, like the real one.
  let world: World;
  let water: HTMLCanvasElement;
  let dialog: HTMLDialogElement;

  /** Goes by the window, so the ocean never turns when a taller card leaves it less room. */
  const upright = () => innerHeight > innerWidth;
  const newSeed = () => Math.random() * 2 ** 32;

  function next() {
    hear("tap");
    if (at === NEW) return dialog.close();
    at++;
    if (at === TAP) {
      world = practice(water.clientWidth, water.clientHeight, upright(), true, newSeed());
      species = living(world);
    }
  }

  function choose(blob: Blob | undefined) {
    if (at !== TAP || !blob) return;
    hear("tap");
    chosen = blob;
    offers = offersFor(world, blob.body);
    at = PICK;
  }

  function tapWater(event: MouseEvent) {
    const box = water.getBoundingClientRect();
    const tap = { x: event.clientX - box.left, y: event.clientY - box.top };
    choose(blobAt(world, box.width, box.height, tap));
  }

  function change(body: Body) {
    hear("tap");
    orderChange(world, chosen!.id, body);
    waiting = body;
    // Without the motion, the wait is over at once.
    while (calm.current && at === PICK) advance();
  }

  function advance() {
    practiceStep(world, STEP);
    for (const cue of world.cues) hear(cue);
    if (!world.cues.includes("evolved")) return;
    waiting = null;
    species = living(world);
    at = NEW;
  }

  function live(canvas: HTMLCanvasElement) {
    water = canvas;
    // The dialog isn't open yet, so the canvas has no size. The observer below fits it once it has.
    world = practice(innerWidth, innerHeight, upright(), false, newSeed());
    let last = performance.now();
    let owed = 0;
    let frame = 0;
    const loop = (now: number) => {
      const elapsed = Math.min(0.1, (now - last) / 1000);
      last = now;
      // It holds still behind the pictures, and while there is a change to pick.
      if (!calm.current && !picture && (at !== PICK || waiting)) owed += elapsed;
      for (; owed >= STEP; owed -= STEP) advance();
      drawOcean(canvas, world, chosen?.id ?? null);
      frame = requestAnimationFrame(loop);
    };
    const observer = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = canvas;
      if (!clientWidth || !clientHeight) return;
      refit(world, clientWidth, clientHeight, upright());
      const density = Math.min(2, devicePixelRatio);
      canvas.width = Math.round(clientWidth * density);
      canvas.height = Math.round(clientHeight * density);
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

  function open(element: HTMLDialogElement) {
    dialog = element;
    element.showModal();
  }
  const focus = (element: HTMLElement) => element.focus();
</script>

<dialog {@attach open} onclose={() => ondone(at === NEW)} aria-label="How to play">
  <div class="scene">
    <canvas class={["water", { picture }]} {@attach live} onclick={tapWater}></canvas>
    {#if at === MATCH}
      <div class="lesson" role="img" aria-label="A red blob with a triangle receptor, about to eat a red triangle.">
        <div class="match">
          <canvas class="meal" {@attach (canvas) => drawMeal(canvas, { color: "red", shape: "triangle" })}></canvas>
          <span class="food">food</span>
          <canvas class="big" {@attach (canvas) => drawPortrait(canvas, PLAIN)}></canvas>
          <span class="receptor">receptor</span>
          <span class="color">color</span>
        </div>
      </div>
    {:else if at === SPLIT}
      <div class="lesson" role="img" aria-label="An empty blob fills up, then splits in two.">
        <div class="stage"><canvas {@attach (canvas) => drawPortrait(canvas, PLAIN, 0)}></canvas>empty</div>
        <Icon name="more" />
        <div class="stage"><canvas {@attach (canvas) => drawPortrait(canvas, PLAIN, 1)}></canvas>full</div>
        <Icon name="more" />
        <div class="stage">
          <span class="twins">
            <canvas {@attach (canvas) => drawPortrait(canvas, PLAIN, 0.5)}></canvas>
            <canvas {@attach (canvas) => drawPortrait(canvas, PLAIN, 0.5)}></canvas>
          </span>two blobs
        </div>
      </div>
    {/if}
  </div>

  <div class="card">
    {#if waiting}
      <p>Watch the blob with the dashed ring.</p>
    {:else}
      {#key at}
        <!-- Takes the focus, so each step is read out and Tab carries on from it. -->
        <div class="words" tabindex="-1" {@attach focus}>
          <h2>{lesson.title}</h2>
          <p>{lesson.text}</p>
        </div>
      {/key}
    {/if}

    {#if at === TAP || at === NEW}
      <!-- The same blobs as buttons, as in the game, for those who can't tap the water. -->
      <Species {species} all={false} chosen={undefined} onchoose={(id) => choose(fullest(world, id))} />
    {:else if at === PICK}
      <Evolve from={chosen?.body} {waiting} {offers} countdown="" news="" onchange={change} />
    {/if}

    {#if at !== TAP && at !== PICK}
      <button type="button" class="button accent main" onclick={next}>
        {at === BLOBS ? "Show me how" : at !== NEW ? "Next" : replay ? "Back to the game" : "Start playing"}
      </button>
    {/if}
    {#if at === BLOBS}
      <button type="button" class="button main" onclick={() => dialog.close()}>{replay ? "Close" : "Skip"}</button>
    {:else}
      <div class="dots" role="img" aria-label="Step {at + 1} of {LESSONS.length}">
        {#each LESSONS as { title }, i (title)}<i class={{ lit: i <= at }}></i>{/each}
      </div>
    {/if}
  </div>

  {#if at !== BLOBS && at !== NEW}
    <button type="button" class="button leave" onclick={() => dialog.close()}>{replay ? "Close" : "Skip"}</button>
  {/if}
</dialog>

<style>
  dialog {
    box-sizing: border-box;
    inline-size: 100%;
    max-inline-size: none;
    block-size: 100dvh;
    max-block-size: none;
    padding: 0;
    border: 0;
    overflow: hidden;
    background: var(--color-water-deep);
    color: var(--color-text);
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
  }
  dialog[open] {
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
  }
  .scene {
    position: relative;
    min-block-size: 0;
  }
  .water {
    position: absolute;
    inline-size: 100%;
    block-size: 100%;
    cursor: pointer;
    transition: opacity var(--duration-base) var(--ease-out);
  }
  .water.picture {
    opacity: 0.12;
    cursor: auto;
  }
  .lesson {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    pointer-events: none;
  }
  /* Level with the blobs, not with the blobs and their names. */
  .lesson > :global(svg) {
    margin-block-end: var(--space-5);
  }
  .match {
    position: relative;
    display: grid;
    justify-items: center;
  }
  .big {
    inline-size: var(--size-lesson);
    block-size: var(--size-lesson);
  }
  .meal {
    inline-size: var(--size-target);
    block-size: var(--size-target);
  }
  /* Each label has a line to what it names. */
  .match > span {
    position: absolute;
    inset-inline-start: calc(50% + var(--reach));
    display: flex;
    align-items: center;
    gap: var(--space-2);
    translate: 0 -50%;
  }
  .match > span::before {
    content: "";
    inline-size: calc(var(--size-lesson) / 2 - var(--reach) + var(--space-2));
    border-block-start: var(--line-width) solid var(--color-text-muted);
  }
  .food {
    --reach: var(--space-5);
    inset-block-start: calc(var(--size-target) / 2);
  }
  /* Where drawPortrait puts them. */
  .receptor {
    --reach: var(--space-4);
    inset-block-start: calc(var(--size-target) + var(--size-lesson) * 0.165);
  }
  .color {
    --reach: calc(var(--size-lesson) * 0.2);
    inset-block-start: calc(var(--size-target) + var(--size-lesson) * 0.42);
  }
  .stage {
    display: grid;
    justify-items: center;
  }
  .stage canvas {
    inline-size: calc(var(--size-lesson) / 2);
    block-size: calc(var(--size-lesson) / 2);
  }
  .twins {
    display: flex;
  }
  .twins > canvas + canvas {
    margin-inline-start: calc(-1 * var(--space-3));
  }
  .card {
    display: grid;
    gap: var(--space-3);
    box-sizing: border-box;
    inline-size: min(100%, var(--size-panel-low));
    /* With big text on a short screen it scrolls, and a strip of water still shows. */
    max-block-size: calc(100dvh - var(--edge-top) - var(--size-target));
    overflow-y: auto;
    margin-inline: auto;
    padding: var(--space-4) var(--space-4) var(--edge-bottom);
    border: var(--border-width) solid var(--color-border);
    border-block-end: 0;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    background: var(--color-panel);
  }
  /* This card never gets as wide as the game's panel, so its choices stay two across. */
  .card :global(.offers) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .words:focus {
    outline: none;
  }
  .words > h2 {
    margin-block-end: var(--space-1);
    font-size: var(--text-lg);
  }
  .main {
    min-block-size: var(--size-chip);
    border-radius: var(--radius-full);
    font-weight: var(--weight-bold);
  }
  .dots {
    display: flex;
    justify-content: center;
    gap: var(--space-2);
  }
  .dots > i {
    inline-size: var(--space-2);
    block-size: var(--space-2);
    border-radius: var(--radius-full);
    background: var(--color-pressed);
  }
  .dots > .lit {
    background: var(--color-accent);
  }
  .leave {
    position: absolute;
    inset-block-start: var(--edge-top);
    inset-inline-end: var(--edge-side);
    border-radius: var(--radius-full);
    background: var(--color-glass);
  }
  @media (prefers-reduced-motion: reduce) {
    .water {
      transition: none;
    }
  }
</style>
