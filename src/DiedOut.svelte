<script lang="ts">
  import { clock } from "./words";

  let {
    most,
    onrestart,
    friend,
  }: {
    most: number;
    onrestart: () => void;
    /** Only for an ocean taken over from a friend. */
    friend?: {
      /** How long the player kept it alive, in seconds. */
      kept: number;
      /** What to call going to the player's own ocean. */
      own: string;
      onown: () => void;
      /** Whether the moment it started from can be opened again. */
      again: boolean;
      onretry: () => void;
      onsend: () => void;
    };
  } = $props();

  const number = new Intl.NumberFormat("en");
  const focus = (button: HTMLButtonElement) => button.focus();
</script>

<section class={{ friend }}>
  <h2>Your blobs died out</h2>
  {#if friend}
    <dl>
      <div><dt class="muted">you kept them going</dt><dd>{clock(friend.kept)}</dd></div>
      <div><dt class="muted">most alive</dt><dd>{number.format(most)}</dd></div>
    </dl>
    {#if friend.again}
      <button type="button" class="button accent" {@attach focus} onclick={friend.onretry}>Try that moment again</button>
      <button type="button" class="button" onclick={friend.onsend}>Send it back</button>
    {/if}
    <button type="button" class="button" onclick={friend.onown}>{friend.own}</button>
  {:else}
    <p class="muted">You had {number.format(most)} alive at your peak.</p>
    <button type="button" class="button accent" {@attach focus} onclick={onrestart}>Start a new ocean</button>
  {/if}
</section>

<style>
  button {
    inline-size: 100%;
    min-block-size: var(--size-chip);
    margin-block-start: var(--space-3);
    border-radius: var(--radius-full);
    font-weight: var(--weight-bold);
  }
  .friend {
    display: grid;
    gap: var(--space-2);
  }
  .friend > button {
    margin: 0;
  }
  dl {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-2);
    margin: 0;
  }
  dl > div {
    display: flex;
    flex-direction: column-reverse;
    padding: var(--space-2);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    text-align: center;
  }
  dt {
    font-size: var(--text-sm);
  }
  dd {
    margin: 0;
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
    line-height: var(--leading-tight);
  }
</style>
