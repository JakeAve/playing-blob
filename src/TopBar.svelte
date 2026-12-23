<script lang="ts">
  import Icon from "./Icon.svelte";

  let {
    population,
    trend,
    audible,
    paused,
    fast,
    onhistory,
    onsound,
    onpause,
    onfast,
  }: {
    population: number;
    /** The population so far, as an SVG path. */
    trend: string;
    audible: boolean;
    paused: boolean;
    fast: boolean;
    onhistory: () => void;
    onsound: () => void;
    /** Pauses, or plays on if it is paused already. */
    onpause: () => void;
    onfast: () => void;
  } = $props();

  const number = new Intl.NumberFormat("en");
</script>

<header>
  <h1 class="sr-only">Playing Blob</h1>
  <button
    type="button"
    class="button glass count"
    aria-label="{number.format(population)} alive. History"
    title="History"
    onclick={onhistory}
  >
    <strong>{number.format(population)}</strong>
    <svg viewBox="0 0 46 20" aria-hidden="true"><path d={trend} /></svg>
  </button>
  <div class="controls">
    <button
      type="button"
      class="button glass"
      aria-label="Sound"
      title={audible ? "Sound off" : "Sound on"}
      aria-pressed={audible}
      onclick={onsound}
    >
      <Icon name={audible ? "sound" : "mute"} />
    </button>
    <button
      type="button"
      class={["button glass", { accent: paused }]}
      aria-label={paused ? "Play" : "Pause"}
      title={paused ? "Play" : "Pause"}
      onclick={onpause}
    >
      <Icon name={paused ? "play" : "pause"} />
    </button>
    <button
      type="button"
      class={["button glass", { accent: fast }]}
      aria-label="Fast"
      title="Fast"
      aria-pressed={fast}
      onclick={onfast}
    >
      <Icon name="fast" />
    </button>
  </div>
</header>

<style>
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
  .glass {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border-radius: var(--radius-full);
  }
  .glass:not(.accent) {
    background: var(--color-glass);
  }
  .glass[aria-pressed="true"]:not(.accent) {
    border-color: var(--color-border);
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
</style>
