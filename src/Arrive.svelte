<script lang="ts">
  import Icon from "./Icon.svelte";
  import type { World } from "./sim";
  import { NOTES, sizeUp } from "./words";

  // The ocean is held still while this is open, so nothing here has to keep up with it.
  let {
    world,
    note,
    own,
    onplay,
    onown,
  }: {
    world: World;
    note: number | null;
    /** What to call going to the player's own ocean. */
    own: string;
    onplay: () => void;
    onown: () => void;
  } = $props();

  const focus = (button: HTMLButtonElement) => button.focus();
</script>

<!-- Not a dialog element, because Escape would close it. -->
<div class="card" role="dialog" aria-modal="true" aria-labelledby="arrive" aria-describedby="moment">
  <h2 id="arrive">A friend's ocean</h2>
  <div id="moment">
    {#if note !== null}<p class="note">“{NOTES[note]}”</p>{/if}
    <p class="muted">{sizeUp(world)}</p>
  </div>
  <button type="button" class="button accent" {@attach focus} onclick={onplay}><Icon name="play" />Take over</button>
  <button type="button" class="button" onclick={onown}>{own}</button>
</div>

<style>
  .card {
    position: fixed;
    inset-block-end: var(--edge-bottom);
    inset-inline: var(--edge-side);
    display: grid;
    gap: var(--space-3);
    box-sizing: border-box;
    max-inline-size: var(--size-panel-low);
    max-block-size: calc(100dvh - var(--edge-top) - var(--edge-bottom));
    margin-inline: auto;
    padding: var(--space-4);
    overflow-y: auto;
    border: var(--border-width) solid var(--color-border);
    border-radius: var(--radius-lg);
    background: var(--color-panel);
    text-align: center;
  }
  h2 {
    font-size: var(--text-lg);
  }
  .note {
    font-weight: var(--weight-bold);
  }
  button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    min-block-size: var(--size-chip);
    border-radius: var(--radius-full);
    font-weight: var(--weight-bold);
  }
</style>
