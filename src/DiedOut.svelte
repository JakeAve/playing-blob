<script lang="ts">
  let { most, onrestart }: { most: number; onrestart: () => void } = $props();

  const number = new Intl.NumberFormat("en");
  const focus = (button: HTMLButtonElement) => button.focus();
</script>

<section>
  <h2>Your blobs died out</h2>
  <p class="muted">You had {number.format(most)} alive at your peak.</p>
  <button type="button" class="button accent" {@attach focus} onclick={onrestart}>Start a new ocean</button>
</section>

<style>
  button.accent {
    inline-size: 100%;
    min-block-size: var(--size-chip);
    margin-block-start: var(--space-3);
    border-radius: var(--radius-full);
    font-weight: var(--weight-bold);
  }
</style>
