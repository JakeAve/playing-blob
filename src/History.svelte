<script lang="ts">
  import { drawPortrait } from "./draw";
  import Icon from "./Icon.svelte";
  import type { Body, World } from "./sim";
  import { clock } from "./words";

  // The ocean is held still while this is open, so nothing here has to keep up with it.
  let { world, onclose }: { world: World; onclose: () => void } = $props();

  const LEFT = 48;
  const RIGHT = 24;
  const TOP = 10;
  const BOTTOM = 24;
  const DASHES = ["none", "7 4", "2 4"];
  const number = new Intl.NumberFormat("en");
  /** For the axis, where there is only room for "10K". */
  const short = new Intl.NumberFormat("en", { notation: "compact" });
  const TABS = ["Over time", "Totals"] as const;

  /** Not Math.max(...values), which throws once a very long game passes its argument limit. */
  const highest = (values: number[]) => values.reduce((a, b) => Math.max(a, b), 0);

  const history = $derived(world.history);
  /** Not zero in an ocean taken over partway through. */
  const start = $derived(history[0]!.time);
  const end = $derived(history.at(-1)!.time);
  const most = $derived(highest(history.map((census) => census.total)));

  let tab = $state<(typeof TABS)[number]>("Over time");
  const totalling = $derived(tab === "Totals");
  /** What the top of the graph stands for. Never zero, which a new ocean's spawns are. */
  const top = $derived(totalling ? Math.max(1, world.spawns) : most);

  let width = $state(0);
  let height = $state(0);
  /** Which census is being read: the latest, until someone points at another. */
  let picked = $state<number | null>(null);
  let focused = $state<string | null>(null);
  const at = $derived(picked ?? history.length - 1);

  const x = (time: number) => LEFT + ((time - start) / (end - start || 1)) * (width - LEFT - RIGHT);
  const y = (count: number) => height - BOTTOM - (count / top) * (height - TOP - BOTTOM);

  /** Round steps, no more than about `most` of them. */
  function ticks(from: number, to: number, steps: number[], most: number) {
    const gap = steps.find((step) => (to - from) / step <= most) ?? to - from;
    const first = Math.ceil(from / gap);
    return Array.from({ length: Math.floor(to / gap) - first + 1 }, (_, i) => (first + i) * gap);
  }
  const times = $derived(ticks(start, end, [5, 15, 30, 60, 120, 300, 600, 1200, 3600], width / 80));
  const steps = [1, 2, 5].flatMap((step) => [1, 10, 100, 1000, 10000, 100000].map((size) => step * size));
  const counts = $derived(ticks(0, top, steps.toSorted((a, b) => a - b), 5));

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
        spawns: world.spawnsBy.get(id) ?? 0,
        spawned: history.map((census) => census.spawnsBy.get(id) ?? 0),
        color: `var(--color-line-${(i % 8) + 1})`,
        dash: DASHES[Math.floor(i / 8) % DASHES.length]!,
      };
    }),
  );
  const totals = $derived(history.map((census) => census.total));

  /**
   * Unlike a population, a running count never leaves the graph: a species that has died out stays
   * flat. It only starts once there is something to count.
   */
  function running(values: number[]) {
    const first = values.findIndex((value) => value > 0);
    if (first < 0) return "";
    const from = Math.max(0, first - 1);
    return values
      .slice(from)
      .map((value, i) => `${i ? "L" : "M"}${x(history[from + i]!.time).toFixed(1)} ${y(value).toFixed(1)}`)
      .join("");
  }
  const spawned = $derived(running(history.map((census) => census.spawns)));

  function point(event: PointerEvent & { currentTarget: SVGSVGElement }) {
    if (totalling) return;
    const box = event.currentTarget.getBoundingClientRect();
    const along = (event.clientX - box.left - LEFT) / (width - LEFT - RIGHT);
    const time = start + along * (end - start);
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

{#snippet named({ id, body, color, dash }: { id: string; body: Body; color: string; dash: string })}
  <button
    type="button"
    class="name"
    aria-pressed={focused === id}
    onclick={() => (focused = focused === id ? null : id)}
  >
    {@render key(color, dash)}
    <!-- Portraits measure themselves, so they wait until the dialog has a size. -->
    {#if width}<canvas {@attach portrait(body)}></canvas>{/if}
    {id}
  </button>
{/snippet}

<dialog class={{ totalling }} {@attach open} {onclose} aria-labelledby="history">
  <header>
    <h2 id="history">History</h2>
    <form method="dialog"><button aria-label="Close" title="Close"><Icon name="close" /></button></form>
  </header>

  <div class="tabs" role="group" aria-label="View">
    {#each TABS as name (name)}
      <button type="button" aria-pressed={tab === name} onclick={() => ((tab = name), (focused = null))}>{name}</button>
    {/each}
  </div>

  {#if totalling}
    <p class="sum"><strong>{number.format(world.spawns)}</strong> total spawns</p>
  {/if}

  <div class="chart" bind:clientWidth={width} bind:clientHeight={height}>
    {#if width}
      <svg
        role="img"
        aria-label={totalling
          ? "Spawns over time, in total and for each species. The table below has the numbers."
          : "Population over time, in total and for each species. The table below has the numbers."}
        onpointermove={point}
        onpointerdown={point}
      >
        {#each counts as count (count)}
          <line class="grid" x1={LEFT} x2={width - RIGHT} y1={y(count)} y2={y(count)} />
          <text x={LEFT - 8} y={y(count)} dy="0.35em" text-anchor="end">{short.format(count)}</text>
        {/each}
        {#each times as time (time)}
          <text x={x(time)} y={height - 4} text-anchor={time > start ? "middle" : "start"}>{clock(time)}</text>
        {/each}
        {#if totalling}
          <path class={["total", focused && "faded"]} d={spawned} />
          {#each species as { id, spawned, color, dash } (id)}
            <path
              class={{ faded: focused && focused !== id, focused: focused === id }}
              d={running(spawned)}
              style:stroke={color}
              stroke-dasharray={dash}
            />
          {/each}
        {:else}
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
        {/if}
      </svg>
    {/if}
  </div>
  {#if totalling}
    <div class="list">
      <table>
        <thead>
          <tr>
            <th scope="col">Species</th>
            <th scope="col">Spawns</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row"><span class="name">{@render key("var(--color-text)", "none")} Total</span></th>
            <td>{number.format(world.spawns)}</td>
          </tr>
          {#each species.toSorted((a, b) => b.spawns - a.spawns) as kind (kind.id)}
            <tr class={{ gone: !kind.values.at(-1) }}>
              <th scope="row">
                {@render named(kind)}
              </th>
              <td>{number.format(kind.spawns)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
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
          <!-- A shared ocean knows of species that died before its history begins. -->
          {#each species.filter((kind) => kind.most).toSorted((a, b) => b.most - a.most) as kind (kind.id)}
            <tr class={{ gone: !kind.values[at] }}>
              <th scope="row">
                {@render named(kind)}
              </th>
              <td>{number.format(kind.values[at]!)}</td>
              <td>{number.format(kind.most)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</dialog>

<style>
  /* It rises from the bottom, like the panel. */
  dialog {
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    inline-size: 100%;
    max-inline-size: none;
    block-size: calc(100dvh - var(--edge-top) - var(--space-3));
    max-block-size: none;
    margin-block-end: 0;
    padding: var(--space-3) var(--edge-side) var(--edge-bottom);
    border: var(--border-width) solid var(--color-border);
    border-block-end: 0;
    border-radius: var(--radius-lg) var(--radius-lg) 0 0;
    background: var(--color-bg);
    color: var(--color-text);
  }
  dialog::backdrop {
    background: var(--color-veil);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-block-end: var(--space-3);
  }
  header button {
    display: grid;
    place-content: center;
    inline-size: var(--size-target);
    padding: 0;
    border-radius: var(--radius-full);
  }
  h2 {
    line-height: var(--leading-normal);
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
  .tabs {
    display: flex;
    gap: var(--space-1);
    margin-block-end: var(--space-3);
    padding: var(--space-1);
    border-radius: var(--radius-full);
    background: var(--color-surface);
  }
  .tabs button {
    flex: 1;
    border-color: transparent;
    border-radius: var(--radius-full);
  }
  .tabs button[aria-pressed="true"] {
    background: var(--color-accent);
    color: var(--color-bg);
    font-weight: var(--weight-bold);
  }
  .sum {
    margin: 0 0 var(--space-3);
    color: var(--color-text-muted);
    text-align: center;
  }
  .sum strong {
    display: block;
    color: var(--color-text);
    font-size: var(--text-lg);
    line-height: var(--leading-tight);
    font-variant-numeric: tabular-nums;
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
    white-space: nowrap;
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
  .name canvas {
    inline-size: var(--size-target);
    block-size: var(--size-target);
  }

  /* With the width for it: the graph on the left, the table on the right. */
  @media (width >= 35rem) {
    dialog {
      inline-size: var(--size-panel);
      max-block-size: var(--size-history);
      display: grid;
      grid-template: auto auto minmax(0, 1fr) auto / minmax(0, 1fr) minmax(0, 1fr);
      gap: 0 var(--space-4);
    }
    header {
      grid-column: 1 / -1;
      margin-block-end: 0;
    }
    .tabs {
      grid-column: 1 / -1;
      margin-block-start: var(--space-2);
    }
    .chart {
      grid-column: 1;
      block-size: auto;
    }
    input {
      grid-column: 1;
    }
    .list {
      grid-area: 3 / 2 / 5 / 3;
    }
    /* The total sits over the graph, where the slider's row would be under it. */
    dialog.totalling {
      grid-template-rows: auto auto auto minmax(0, 1fr);
    }
    .sum {
      grid-area: 3 / 1;
    }
    .totalling .chart {
      grid-row: 4;
    }
  }
</style>
