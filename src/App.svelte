<script lang="ts">
  import { tick, untrack } from "svelte";
  import { createDish } from "./dish";
  import {
    GOAL,
    THREAT_KEYS,
    THREATS,
    TRAIT_KEYS,
    TRAITS,
    growthFactor,
    lethality,
    newGame,
    step,
    type Trait,
  } from "./sim";

  const rng = Math.random;
  const number = new Intl.NumberFormat("en");
  const percent = new Intl.NumberFormat("en", { style: "percent" });
  const signed = new Intl.NumberFormat("en", { signDisplay: "exceptZero" });

  const opening = newGame(rng);
  let game = $state.raw(opening);
  let population = $state(opening.population);
  let report = $state("A hundred bacteria, one dish. Pick a mutation to begin.");
  let busy = $state(false);
  let dish: ReturnType<typeof createDish>;
  let restartButton = $state<HTMLButtonElement>();
  let firstOffer = $state<HTMLButtonElement>();

  const owned = $derived(TRAIT_KEYS.filter((key) => game.traits[key]));

  function attachDish(canvas: HTMLCanvasElement) {
    dish = createDish(canvas);
    // Untracked: otherwise every turn would tear down and rebuild the dish.
    untrack(() => dish.reset(game));
    return () => dish.destroy();
  }

  function outcome(trait: Trait) {
    // This turn is fully predictable, so preview it with the real rules.
    const { state } = step(game, trait, rng);
    return state.status === "extinct" ? "extinct" : number.format(state.population);
  }

  async function choose(trait: Trait) {
    if (busy) return;
    busy = true;
    const turn = step(game, trait, rng);
    await dish.play(turn, () => (population = turn.grown));
    game = turn.state;
    population = game.population;
    report = `${TRAITS[trait].name} evolved. The colony grew to ${number.format(turn.grown)}, then the ${THREATS[turn.event.threat].toLowerCase()} killed ${number.format(turn.grown - game.population)}.`;
    busy = false;
    if (game.status !== "playing") {
      await tick();
      restartButton?.focus();
    }
  }

  async function restart() {
    game = newGame(rng);
    population = game.population;
    report = "A fresh dish. Pick a mutation to begin.";
    dish.reset(game);
    await tick();
    firstOffer?.focus();
  }
</script>

<main>
  <canvas {@attach attachDish}>Petri dish holding {number.format(population)} bacteria</canvas>

  <div class="panel">
    <header>
      <h1>Evolution</h1>
      <p class="muted">Generation {game.turn} of {GOAL}</p>
      <p><strong class="population">{number.format(population)}</strong> bacteria</p>
    </header>

    <p role="status">{report}</p>

    {#if game.status === "playing"}
      <section aria-labelledby="threats">
        <h2 id="threats">What's coming</h2>
        <ol class="threats">
          {#each game.forecast as event, i (game.turn + i)}
            <li style:--threat="var(--color-{event.threat})">
              <span class="muted">{["This turn", "Next turn", "After that"][i]}</span>
              <strong>{THREATS[event.threat]}</strong>
              <span>kills {percent.format(lethality(game.stats, event))}</span>
            </li>
          {/each}
        </ol>
      </section>

      <section aria-labelledby="offers">
        <h2 id="offers">Choose a mutation</h2>
        <div class="offers">
          <!-- Keyed by position on purpose: the buttons persist, so keyboard focus does too. -->
          {#each game.offers as trait, i (i)}
            {#snippet body()}
              <strong>{TRAITS[trait].name}{game.traits[trait] ? ` (level ${game.traits[trait] + 1})` : ""}</strong>
              <span class="muted">{TRAITS[trait].blurb}</span>
              <span class="effects">
                {#each Object.entries(TRAITS[trait].fx) as [stat, amount] (stat)}
                  <span class={{ cost: amount < 0 }}>{signed.format(amount)} {stat}</span>
                {/each}
              </span>
              <span>This turn: {number.format(game.population)} → {outcome(trait)}</span>
            {/snippet}
            {#if i === 0}
              <button type="button" aria-disabled={busy} bind:this={firstOffer} onclick={() => choose(trait)}>{@render body()}</button>
            {:else}
              <button type="button" aria-disabled={busy} onclick={() => choose(trait)}>{@render body()}</button>
            {/if}
          {/each}
        </div>
      </section>
    {:else}
      <section aria-labelledby="result">
        <h2 id="result">{game.status === "won" ? "Your colony survived" : "Extinct"}</h2>
        <p>
          {game.status === "won"
            ? `${GOAL} generations, ${number.format(game.population)} bacteria still going.`
            : `Your colony lasted ${game.turn} ${game.turn === 1 ? "generation" : "generations"}. Watch the threats two turns out, not just the next one.`}
        </p>
        <button type="button" bind:this={restartButton} onclick={restart}>Start a new colony</button>
      </section>
    {/if}

    <section aria-labelledby="genome">
      <h2 id="genome">Your bacteria</h2>
      <dl>
        <div>
          <dt>Growth</dt>
          <dd>×{growthFactor(game.stats).toFixed(1)}</dd>
        </div>
        {#each THREAT_KEYS as key (key)}
          <div>
            <dt>{THREATS[key]}</dt>
            <dd>{signed.format(game.stats[key])}</dd>
          </div>
        {/each}
      </dl>
      {#if owned.length}
        <p class="muted">{owned.map((key) => TRAITS[key].name + (game.traits[key]! > 1 ? ` ×${game.traits[key]}` : "")).join(", ")}</p>
      {/if}
    </section>
  </div>
</main>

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
    gap: var(--space-5);
    max-width: var(--size-page);
    margin-inline: auto;
    padding: var(--space-4);
  }
  canvas {
    width: var(--size-dish);
    aspect-ratio: 1;
    justify-self: center;
  }
  .panel {
    display: grid;
    gap: var(--space-5);
    align-content: start;
  }
  h1,
  h2,
  p,
  ol,
  dl,
  dd {
    margin: 0;
    padding: 0;
  }
  h1,
  h2 {
    font-size: var(--text-lg);
    line-height: var(--leading-tight);
  }
  h2 {
    font-size: var(--text-base);
    margin-block-end: var(--space-2);
  }
  strong {
    font-weight: var(--weight-bold);
  }
  .muted {
    color: var(--color-text-muted);
  }
  .population {
    font-size: var(--text-2xl);
    line-height: var(--leading-tight);
    font-variant-numeric: tabular-nums;
  }
  .threats {
    display: grid;
    gap: var(--space-1);
    list-style: none;
  }
  .threats li {
    display: grid;
    grid-template-columns: 1fr 1.3fr auto;
    gap: var(--space-2);
  }
  .threats strong {
    color: var(--threat);
  }
  .offers {
    display: grid;
    gap: var(--space-2);
  }
  button {
    display: grid;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-4);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
    transition: border-color var(--duration-fast) var(--ease-out);
  }
  button:hover {
    border-color: var(--color-accent);
  }
  button:focus-visible {
    outline: var(--focus-width) solid var(--color-accent);
    outline-offset: var(--focus-width);
  }
  button[aria-disabled="true"] {
    opacity: 0.55;
    cursor: default;
  }
  section > button {
    margin-block-start: var(--space-4);
  }
  .effects {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    font-weight: var(--weight-bold);
  }
  .cost {
    color: var(--color-danger);
  }
  dl {
    display: grid;
    gap: var(--space-1);
  }
  dl + p {
    margin-block-start: var(--space-2);
  }
  dl div {
    display: flex;
    justify-content: space-between;
  }
  dd {
    font-variant-numeric: tabular-nums;
  }
  @media (min-width: 56rem) {
    main {
      grid-template-columns: 1fr var(--size-panel);
      gap: var(--space-6);
      padding: var(--space-5);
    }
    canvas {
      position: sticky;
      inset-block-start: var(--space-5);
    }
  }
</style>
