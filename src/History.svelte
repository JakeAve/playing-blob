<script lang="ts">
  import { drawPortrait } from "./draw";
  import Icon from "./Icon.svelte";
  import type { Body, World } from "./sim";

  // The ocean is held still while this is open, so nothing here has to keep up with it.
  let { world, onclose }: { world: World; onclose: () => void } = $props();

  const LEFT = 40;
  const RIGHT = 24;
  const TOP = 10;
  const BOTTOM = 24;
  const DASHES = ["none", "7 4", "2 4"];
  const number = new Intl.NumberFormat("en");

  /** Not Math.max(...values), which throws once a very long game passes its argument limit. */
  const highest = (values: number[]) => values.reduce((a, b) => Math.max(a, b), 0);

  const history = $derived(world.history);
  const end = $derived(history.at(-1)!.time);
  const most = $derived(highest(history.map((census) => census.total)));

  let width = $state(0);
  let height = $state(0);
  /** Which census is being read: the latest, until someone points at another. */
  let picked = $state<number | null>(null);
  let focused = $state<string | null>(null);
  const at = $derived(picked ?? history.length - 1);

  const x = (time: number) => LEFT + (time / (end || 1)) * (width - LEFT - RIGHT);
  const y = (count: number) => height - BOTTOM - (count / most) * (height - TOP - BOTTOM);

  const clock = (time: number) =>
    `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, "0")}`;

  /** Round steps, no more than about `most` of them. */
  function ticks(top: number, steps: number[], most: number) {
    const gap = steps.find((step) => top / step <= most) ?? top;
    return Array.from({ length: Math.floor(top / gap) + 1 }, (_, i) => i * gap);
  }
  const times = $derived(ticks(end, [5, 15, 30, 60, 120, 300, 600, 1200, 3600], width / 80));
  const counts = $derived(ticks(most, [1, 2, 5, 10, 20, 50, 100, 200, 500], 5));

  /** Touches zero on the way in and out, and draws nothing while a species is gone. */
  function path(values: number[]) {
    let d = "";
    let drawing = false;
    values.forEach((value, i) => {
      if (!value && !values[i - 1] && !values[i + 1]) return void (drawing = false);
      // Between two lives the line lifts off, rather than running along the axis.
      if (!value && !values[i - 1]) drawing = false;
      d += `${drawing ? "L" : "M"}${x(history[i]!.time).toFixed(1)} ${y(value).toFixed(1)}`;
      drawing = true;
    });
    return d;
  }

  // Color goes by order of appearance and so never changes. Past eight, dashes tell repeats apart.
  // ponytail: line styles repeat after 24 species; picking one in the table still singles it out.
  const species = $derived(
    [...world.species].map(([id, body], i) => {
      const values = history.map((census) => census.counts.get(id) ?? 0);
      return {
        id,
        body,
        values,
        most: highest(values),
        color: `var(--color-line-${(i % 8) + 1})`,
        dash: DASHES[Math.floor(i / 8) % DASHES.length]!,
      };
    }),
  );
  const totals = $derived(history.map((census) => census.total));

  function point(event: PointerEvent & { currentTarget: SVGSVGElement }) {
    const box = event.currentTarget.getBoundingClientRect();
    const time = ((event.clientX - box.left - LEFT) / (width - LEFT - RIGHT)) * end;
    let best = 0;
    history.forEach((census, i) => {
      if (Math.abs(census.time - time) < Math.abs(history[best]!.time - time)) best = i;
    });
    picked = best;
  }

  const open = (dialog: HTMLDialogElement) => dialog.showModal();
  const portrait = (body: Body) => (canvas: HTMLCanvasElement) => drawPortrait(canvas, body);
</script>

{#snippet key(color: string, dash: string)}
  <svg class="key" viewBox="0 0 24 8" aria-hidden="true">
    <path d="M0 4H24" style:stroke={color} stroke-dasharray={dash} />
  </svg>
{/snippet}

<dialog {@attach open} {onclose} aria-labelledby="history">
  <header>
    <h2 id="history">History</h2>
    <form method="dialog"><button aria-label="Close"><span>Close</span><Icon name="close" /></button></form>
  </header>

  <div class="chart" bind:clientWidth={width} bind:clientHeight={height}>
    {#if width}
      <svg
        role="img"
        aria-label="Population over time, in total and for each species. The table below has the numbers."
        onpointermove={point}
        onpointerdown={point}
      >
        {#each counts as count (count)}
          <line class="grid" x1={LEFT} x2={width - RIGHT} y1={y(count)} y2={y(count)} />
          <text x={LEFT - 8} y={y(count)} dy="0.35em" text-anchor="end">{number.format(count)}</text>
        {/each}
        {#each times as time (time)}
          <text x={x(time)} y={height - 4} text-anchor={time ? "middle" : "start"}>{clock(time)}</text>
        {/each}
        <line class="crosshair" x1={x(history[at]!.time)} x2={x(history[at]!.time)} y1={TOP} y2={height - BOTTOM} />
        <path class={["total", focused && "faded"]} d={path(totals)} />
        {#each species as { id, values, color, dash } (id)}
          <path
            class={{ faded: focused && focused !== id, focused: focused === id }}
            d={path(values)}
            style:stroke={color}
            stroke-dasharray={dash}
          />
        {/each}
      </svg>
    {/if}
  </div>
  <input
    type="range"
    min="0"
    max={history.length - 1}
    value={at}
    oninput={(event) => (picked = event.currentTarget.valueAsNumber)}
    aria-label="Time"
    aria-valuetext={clock(history[at]!.time)}
  />

  <div class="list">
    <table>
      <thead>
        <tr>
          <th scope="col">Species</th>
          <th scope="col">At {clock(history[at]!.time)}</th>
          <th scope="col">Peak</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row"><span class="name">{@render key("var(--color-text)", "none")} Total</span></th>
          <td>{number.format(totals[at]!)}</td>
          <td>{number.format(most)}</td>
        </tr>
        {#each species.toSorted((a, b) => b.most - a.most) as kind (kind.id)}
          <tr class={{ gone: !kind.values[at] }}>
            <th scope="row">
              <button
                type="button"
                class="name"
                aria-pressed={focused === kind.id}
                onclick={() => (focused = focused === kind.id ? null : kind.id)}
              >
                {@render key(kind.color, kind.dash)}
                <!-- Portraits measure themselves, so they wait until the dialog has a size. -->
                {#if width}<canvas {@attach portrait(kind.body)}></canvas>{/if}
                {kind.id}
              </button>
            </th>
            <td>{number.format(kind.values[at]!)}</td>
            <td>{number.format(kind.most)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</dialog>

<style>
  dialog {
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    inline-size: min(100% - var(--space-4), var(--size-dialog));
    max-block-size: calc(100dvh - var(--space-4));
    padding: var(--space-4);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-bg);
    color: var(--color-text);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-block-end: var(--space-3);
  }
  h2 {
    margin: 0;
    font-size: var(--text-base);
  }
  button {
    min-block-size: var(--size-target);
    padding: var(--space-1) var(--space-4);
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  button:hover {
    border-color: var(--color-accent);
  }
  button:focus-visible,
  input:focus-visible {
    outline: var(--focus-width) solid var(--color-accent);
  }
  .chart {
    flex: none;
    block-size: var(--size-chart);
  }
  .chart svg {
    display: block;
    inline-size: 100%;
    block-size: 100%;
    touch-action: pan-y;
  }
  path {
    fill: none;
    stroke-width: var(--line-width);
    stroke-linejoin: round;
  }
  /* Wider, so it still shows when a lone species' line lies on top of it. */
  .total {
    stroke-width: var(--line-width-strong);
    stroke: var(--color-text);
  }
  .focused {
    stroke-width: var(--line-width-strong);
  }
  .faded {
    opacity: 0.2;
  }
  .grid {
    stroke: var(--color-surface);
  }
  .crosshair {
    stroke: var(--color-text-muted);
  }
  text {
    fill: var(--color-text-muted);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
  input {
    inline-size: 100%;
    margin: var(--space-2) 0;
    accent-color: var(--color-accent);
  }
  .list {
    min-block-size: 0;
    overflow-y: auto;
  }
  table {
    inline-size: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }
  th,
  td {
    padding: var(--space-1) var(--space-2);
    text-align: end;
  }
  th:first-child {
    text-align: start;
  }
  thead {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
  .gone td {
    color: var(--color-text-muted);
  }
  .name {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }
  button.name {
    padding: 0 var(--space-2) 0 0;
    border-color: transparent;
    background: none;
  }
  button.name:hover,
  button.name[aria-pressed="true"] {
    border-color: var(--color-accent);
  }
  .key {
    inline-size: var(--space-6);
    block-size: var(--space-2);
  }
  header :global(svg) {
    display: none;
  }
  .name canvas {
    inline-size: var(--size-target);
    block-size: var(--size-target);
  }

  /* On a phone it rises from the bottom, like the panel. */
  @media (width < 48rem) or (height < 30rem) {
    dialog {
      inline-size: 100%;
      max-inline-size: none;
      block-size: calc(100dvh - var(--edge-top) - var(--space-3));
      max-block-size: none;
      margin-block-end: 0;
      padding: var(--space-3) var(--edge-side) var(--edge-bottom);
      border-inline: 0;
      border-block-end: 0;
      border-radius: var(--radius-lg) var(--radius-lg) 0 0;
      background: var(--color-bg);
    }
    header span {
      display: none;
    }
    header :global(svg) {
      display: block;
    }
    header button {
      display: grid;
      place-content: center;
      inline-size: var(--size-target);
      padding: 0;
      border-radius: var(--radius-full);
    }
    .name {
      white-space: nowrap;
    }
  }
  /* On its side: the graph on the left, the table on the right. */
  @media (height < 30rem) {
    dialog {
      display: grid;
      grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr) minmax(0, 1fr);
      gap: 0 var(--space-4);
    }
    header {
      grid-column: 1 / -1;
      margin-block-end: 0;
    }
    .chart {
      grid-column: 1;
      block-size: auto;
    }
    input {
      grid-column: 1;
    }
    .list {
      grid-area: 2 / 2 / 4 / 3;
    }
  }
</style>
