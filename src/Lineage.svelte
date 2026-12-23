<script lang="ts">
  import { drawPortrait } from "./draw";
  import type { Ancestor, Body } from "./sim";
  import { describe } from "./words";

  let { generation, line }: { generation: number; line: readonly Ancestor[] } = $props();

  // Held, so that the row is only scrolled when the line itself changes.
  const family = $derived(line);

  const portrait = (body: Body) => (canvas: HTMLCanvasElement) => drawPortrait(canvas, body);

  /** The newest end is the one to see first. */
  const toNewest = (row: HTMLElement) => {
    if (family.length) row.scrollLeft = row.scrollWidth;
  };
</script>

<section aria-labelledby="generation">
  <h2 id="generation">Generation {generation}</h2>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (a scrolling row needs the keyboard) -->
  <ol aria-label="Family line, with the generation each change began" tabindex="0" {@attach toNewest}>
    {#each family as ancestor (ancestor.generation)}
      <li>
        <div role="img" aria-label="Generation {ancestor.generation}: {describe(ancestor.body)}">
          <canvas {@attach portrait(ancestor.body)}></canvas>
          <span class="muted">{ancestor.generation}</span>
        </div>
      </li>
    {/each}
  </ol>
</section>

<style>
  section {
    margin-block-end: var(--space-3);
  }
  ol {
    display: flex;
    gap: var(--space-3);
    overflow-x: auto;
    margin: var(--space-2) 0 0;
    padding: 0;
    list-style: none;
    /* Sideways scrolls the row. Up and down still drags the sheet. */
    touch-action: pan-x;
  }
  li {
    position: relative;
    display: flex;
    flex: none;
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
  li > div {
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  /* The link to the one before. */
  li + li::before {
    content: "";
    position: absolute;
    inset-block-start: calc(var(--size-portrait-chip) / 2);
    inset-inline-end: 100%;
    inline-size: var(--space-3);
    border-block-start: var(--border-width) solid var(--color-border);
  }
  canvas {
    inline-size: var(--size-portrait-chip);
    block-size: var(--size-portrait-chip);
  }
</style>
