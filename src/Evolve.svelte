<script lang="ts">
  import { drawPortrait } from "./draw";
  import { kindOf, type Body } from "./sim";
  import { caption, describe } from "./words";

  let {
    from,
    waiting,
    offers,
    countdown,
    news,
    onchange,
  }: {
    /** The body of the chosen blob, if there is one. */
    from: Body | undefined;
    /** What it will change into once it is full. */
    waiting: Body | null | undefined;
    offers: Body[];
    /** When the next set of offers comes, in words. */
    countdown: string;
    news: string;
    onchange: (next: Body) => void;
  } = $props();

  const portrait = (body: Body) => (canvas: HTMLCanvasElement) => drawPortrait(canvas, body);
</script>

<section aria-labelledby="change">
  <h2 id="change">{!from ? "Evolve" : waiting ? "Will change when it's full" : "Evolve this blob into"}</h2>
  <p>{news}</p>
  {#if !from}
    <p class="muted">Tap a blob to evolve it. When it's full, it will split in two as a new species.</p>
  {:else if waiting}
    <div class="waiting" role="img" aria-label={describe(waiting)}><canvas {@attach portrait(waiting)}></canvas></div>
  {:else if !offers.length}
    <p class="muted">Nothing to evolve into yet. Let your blobs grow.</p>
  {:else}
    <div class="offers">
      <!-- The body part comes last, and is the one to notice, so show it first. -->
      {#each offers.toReversed().map((body) => ({ body, ...caption(from, body) })) as offer (kindOf(offer.body))}
        <button type="button" class="button" onclick={() => onchange(offer.body)}>
          <canvas {@attach portrait(offer.body)}></canvas>
          <span><strong>{offer.title}</strong><span class="muted">{offer.detail}</span></span>
        </button>
      {/each}
    </div>
    {#if countdown}
      <p class="muted countdown">{countdown}</p>
    {/if}
  {/if}
</section>

<style>
  .offers {
    display: grid;
    gap: var(--space-2);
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
  .countdown {
    margin-block-start: var(--space-2);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
  .waiting {
    margin-block-start: var(--space-2);
  }
  @media (width >= 35rem) {
    .offers {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  @media (35rem <= width < 45rem) {
    .offers canvas {
      inline-size: var(--size-portrait-chip);
      block-size: var(--size-portrait-chip);
    }
  }
</style>
