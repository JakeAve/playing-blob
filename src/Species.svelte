<script lang="ts">
  import { drawPortrait } from "./draw";
  import type { Living } from "./sim";
  import { describe } from "./words";

  let {
    species,
    all,
    chosen,
    onchoose,
  }: {
    species: Living[];
    /** Show every species, not just the first row. */
    all: boolean;
    /** The id of the species being watched. */
    chosen: string | undefined;
    onchoose: (id: string) => void;
  } = $props();

  /** How many fit in one row on a phone. The grid below has as many columns. */
  const ROW = 6;
  const number = new Intl.NumberFormat("en");
</script>

<section aria-labelledby="kinds">
  <h2 id="kinds" class="sr-only">Your species</h2>
  <div class="species" style:--row={ROW}>
    {#each all ? species : species.slice(0, ROW) as { id, body, count } (id)}
      <button
        type="button"
        class="button"
        aria-pressed={chosen === id}
        aria-label="{describe(body)}: {count} alive"
        onclick={() => onchoose(id)}
      >
        <canvas {@attach (canvas) => drawPortrait(canvas, body)}></canvas>
        <span>{number.format(count)}</span>
      </button>
    {/each}
  </div>
</section>

<style>
  .species {
    display: grid;
    gap: var(--space-2);
    container-type: inline-size;
    grid-template-columns: repeat(var(--row), minmax(0, 1fr));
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
  canvas {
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
  @media (width >= 35rem) {
    .species {
      grid-template-columns: repeat(auto-fill, minmax(var(--size-species), 1fr));
    }
  }
</style>
